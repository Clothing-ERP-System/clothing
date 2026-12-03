import { allocateSequence, connectDB, runInTransaction } from '@/lib/db.js';
import ProductionOrder from '@/models/ProductionOrder.js';
import DesignArticle from '@/models/Design.js';
import CuttingOrder from '@/models/CuttingOrder.js';
import Fabric from '@/models/Fabric.js';
import TrimItem from '@/models/Trims.js';
import { AccountHead, JournalEntry } from '@/models/Accounting.js';
import AuditLog from '@/models/AuditLog.js';
import { successResponse, errorResponse, fromError } from '@/lib/api-response.js';
import { applyListQuery, parseListQuery, pickFields, updateRecord } from '@/lib/query.js';
import { withAuthorization } from '@/lib/authorization.js';
import { adjustWarehouseStock, getWarehouseStock, recordInventoryMovement } from '@/lib/inventory.js';
import { postBalancedJournalEntry } from '@/lib/accounting.js';
import { resolveAndValidateMapping, validateMappingsPresent, getCompanyContext } from '@/lib/accounting-mappings.js';

async function getProduction(request) {
  try {
    await connectDB();
    const query = parseListQuery(request);
    const productionOrders = applyListQuery(await ProductionOrder.find({}).sort({ createdAt: -1 }), query, {
      searchFields: ['productionOrderNumber', 'designCode', 'articleName', 'stitchingLine', 'supervisor'],
    }).items;
    const designs = await DesignArticle.find({ sampleStatus: 'ProductionReady' });
    return successResponse({ productionOrders, designs });
  } catch (error) {
    return fromError(error);
  }
}

async function postProduction(request, actor) {
  try {
    await connectDB();
    const body = await request.json();
    const { action } = body;

    if (action === 'CREATE_PRODUCTION_ORDER') {
      const {
        designCode,
        articleName,
        cuttingOrderRef,
        stitchingLine,
        targetQuantity,
        supervisor,
        targetDate,
        operations,
        warehouseLocation,
        creationRequestId,
      } = body;
      const requestId = String(creationRequestId || '').trim();
      if (!requestId) return errorResponse('A production order request ID is required', 400);
      const existingOrder = await ProductionOrder.findOne({ creationRequestId: requestId });
      if (existingOrder) return successResponse({ productionOrder: existingOrder }, 'Production order was already created');

      if (!designCode || !articleName || !Number.isSafeInteger(Number(targetQuantity)) || Number(targetQuantity) <= 0) {
        return errorResponse('Design, article name and a positive whole-number target quantity are required', 400);
      }
      const designRecord = await DesignArticle.findOne({ designCode });
      const design = designRecord ? await DesignArticle.findByIdForUpdate(designRecord._id) : null;
      if (!design || design.sampleStatus !== 'ProductionReady') {
        return errorResponse('Select an existing production-ready design', 400);
      }
      if (cuttingOrderRef) {
        const cuttingOrder = await CuttingOrder.findOne({ orderNumber: cuttingOrderRef });
        if (!cuttingOrder || cuttingOrder.designCode !== design.designCode ||
          Number(cuttingOrder.targetQuantity) < Number(targetQuantity) ||
          !['BundlingComplete', 'TransferredToStitching'].includes(cuttingOrder.status)) {
          return errorResponse('The cutting order must match this design, contain enough pieces and be ready for stitching', 409);
        }
      }
      const designBom = Array.isArray(design.bom) ? design.bom : [];
      if (designBom.some((line) => !['Fabric', 'Trim'].includes(line.stockItemType) ||
        typeof line.stockItemId !== 'string' || !line.stockItemId ||
        !Number.isFinite(Number(line.quantityPerGarment)) ||
        Number(line.quantityPerGarment) <= 0)) {
        return errorResponse('The design BOM contains unlinked or invalid stock items; update its BOM before production', 409);
      }
      const bomByReference = new Map();
      for (const line of designBom) {
        const stockItemModel = line.stockItemType === 'Fabric' ? Fabric : TrimItem;
        const stockItem = await stockItemModel.findById(line.stockItemId);
        if (!stockItem) {
          return errorResponse(`BOM stock item ${line.stockItemCode || line.stockItemId} no longer exists`, 409);
        }
        const key = `${line.stockItemType}:${stockItem._id}`;
        const requirement = bomByReference.get(key) || {
          stockItemType: line.stockItemType,
          stockItemId: stockItem._id,
          stockItemCode: line.stockItemType === 'Fabric' ? stockItem.fabricCode : stockItem.trimCode,
          itemName: stockItem.name,
          quantityPerGarment: 0,
          unit: line.stockItemType === 'Fabric' ? 'Meters' : stockItem.unit || '',
        };
        requirement.quantityPerGarment += Number(line.quantityPerGarment);
        if (!Number.isFinite(requirement.quantityPerGarment)) {
          return errorResponse('BOM material quantity is outside the supported range', 400);
        }
        bomByReference.set(key, requirement);
      }
      const normalizedBom = [...bomByReference.values()];
      const trimRequirements = normalizedBom.filter((line) => line.stockItemType === 'Trim');
      const fabricRequirements = normalizedBom.filter((line) => line.stockItemType === 'Fabric');
      if (trimRequirements.length && !String(warehouseLocation || '').trim()) {
        return errorResponse('Select the warehouse issuing BOM materials', 400);
      }
      if (fabricRequirements.length) {
        if (fabricRequirements.length !== 1 || !cuttingOrderRef) {
          return errorResponse('A fabric BOM requires exactly one explicit fabric item and its matching cutting order', 409);
        }
        const cuttingOrder = await CuttingOrder.findOne({ orderNumber: cuttingOrderRef });
        const fabricRequirement = fabricRequirements[0];
        let issuedFromBomFabric = 0;
        for (const rollAllocation of cuttingOrder?.rollsAllocated || []) {
          const sourceFabric = await Fabric.findOne({ 'rolls.rollNumber': rollAllocation.rollNumber });
          if (sourceFabric?._id === fabricRequirement.stockItemId) {
            issuedFromBomFabric += Number(rollAllocation.metersIssued);
          }
        }
        const requiredFabric = Number(fabricRequirement.quantityPerGarment) * Number(targetQuantity);
        if (!cuttingOrder || !Number.isFinite(issuedFromBomFabric) || issuedFromBomFabric < requiredFabric) {
          return errorResponse('The linked cutting order did not issue enough of the BOM fabric stock item', 409);
        }
      }
      const materialRequirements = normalizedBom.map((line) => ({
        stockItemType: line.stockItemType,
        stockItemId: line.stockItemId,
        stockItemCode: line.stockItemCode,
        itemName: line.itemName,
        quantityPerGarment: Number(line.quantityPerGarment),
        requiredQuantity: Number(line.quantityPerGarment) * Number(targetQuantity),
        unit: line.unit,
        sourceModule: line.stockItemType === 'Fabric' ? 'Cutting' : 'Production',
      }));
      if (materialRequirements.some((line) => !Number.isFinite(line.requiredQuantity) || line.requiredQuantity <= 0)) {
        return errorResponse('BOM material requirements are outside the supported quantity range', 400);
      }
      const sequence = await allocateSequence('production_order');
      const productionOrderNumber = `PROD-${new Date().getFullYear()}-${String(sequence).padStart(4, '0')}`;

      const order = await ProductionOrder.create({
        creationRequestId: requestId,
        productionOrderNumber,
        designCode,
        articleName: design.title,
        cuttingOrderRef: cuttingOrderRef || '',
        stitchingLine: stitchingLine || '',
        targetQuantity: Number(targetQuantity),
        completedQuantity: 0,
        wipQuantity: Number(targetQuantity),
        rejectedQuantity: 0,
        supervisor: supervisor || '',
        status: 'InProduction',
        startDate: new Date(),
        targetDate: targetDate || null,
        operations: Array.isArray(operations) ? operations : [],
        dailyLogs: [],
        warehouseLocation: String(warehouseLocation || '').trim(),
        materialRequirements,
        materialConsumptions: [],
        materialsConsumedAt: null,
      });

      await AuditLog.create({
        userName: supervisor || '',
        action: 'CREATE',
        module: 'Stitching & Production',
        recordId: productionOrderNumber,
        description: `Production Order ${productionOrderNumber} scheduled on ${stitchingLine} for ${targetQuantity} pcs`,
      });

      return successResponse({ productionOrder: order }, 'Production Order initiated');
    }

    if (action === 'LOG_DAILY_OUTPUT') {
      const {
        orderId,
        piecesProduced,
        hoursWorked,
        operatorCount,
        efficiencyPercentage,
        supervisorNotes,
        shift,
        operatorCode,
        samMinutes,
        downtimeMinutes,
        bottleneckStage,
      } = body;
      const order = await ProductionOrder.findByIdForUpdate(orderId);
      if (!order) return errorResponse('Production Order not found', 404);
      if (order.status !== 'InProduction') {
        return errorResponse('Daily output can only be logged for an order in production', 409);
      }
      if ((order.materialRequirements || []).some((line) => line.stockItemType === 'Trim') &&
        !order.materialsConsumedAt) {
        return errorResponse('Consume the production BOM materials before logging production output', 409);
      }

      const pieces = Number(piecesProduced);
      const hours = Number(hoursWorked);
      const operators = Number(operatorCount);
      const sam = Number(samMinutes || 0);
      const downtime = Number(downtimeMinutes || 0);
      const earnedMinutes = sam > 0 ? Number((pieces * sam).toFixed(2)) : 0;
      const availableMinutes = operators > 0 && hours > 0 ? operators * hours * 60 : 0;
      const computedEfficiency =
        sam > 0 && availableMinutes > 0 && (efficiencyPercentage === undefined || efficiencyPercentage === '' || Number(efficiencyPercentage) === 0)
          ? Math.min(100, Number(((earnedMinutes / availableMinutes) * 100).toFixed(1)))
          : Number(efficiencyPercentage);
      const efficiency = computedEfficiency;
      const targetQuantity = Number(order.targetQuantity);
      const completedQuantity = Number(order.completedQuantity || 0);
      const remainingQuantity = targetQuantity - completedQuantity;
      if (!Number.isFinite(targetQuantity) || targetQuantity <= 0 ||
        !Number.isFinite(completedQuantity) || completedQuantity < 0 ||
        !Number.isSafeInteger(pieces) || pieces <= 0 || pieces > remainingQuantity) {
        return errorResponse('Output must be a positive whole number and cannot exceed the remaining target quantity', 400);
      }
      if (!Number.isFinite(hours) || hours < 0 ||
        !Number.isInteger(operators) || operators < 0 ||
        !Number.isFinite(downtime) || downtime < 0 ||
        !Number.isFinite(sam) || sam < 0 ||
        !Number.isFinite(efficiency) || efficiency < 0 || efficiency > 100) {
        return errorResponse('Hours, operator count, SAM, downtime and efficiency must be valid non-negative values; efficiency cannot exceed 100%', 400);
      }
      order.dailyLogs = Array.isArray(order.dailyLogs) ? order.dailyLogs : [];
      order.dailyLogs.push({
        date: new Date(),
        shift: String(shift || '').trim(),
        operatorCode: String(operatorCode || '').trim(),
        piecesProduced: pieces,
        hoursWorked: hours,
        operatorCount: operators,
        samMinutes: sam,
        earnedMinutes,
        downtimeMinutes: downtime,
        bottleneckStage: String(bottleneckStage || '').trim(),
        efficiencyPercentage: efficiency,
        supervisorNotes: supervisorNotes || '',
      });
      order.totalDowntimeMinutes = Number(order.totalDowntimeMinutes || 0) + downtime;

      order.completedQuantity = (order.completedQuantity || 0) + pieces;
      order.wipQuantity = Math.max(0, (order.targetQuantity || 0) - order.completedQuantity);

      if (order.completedQuantity >= order.targetQuantity) {
        order.status = 'FinishingStage';
      }

      await order.save();

      return successResponse({ productionOrder: order }, 'Daily output logged');
    }

    if (action === 'CONSUME_BOM_MATERIALS') {
      return await runInTransaction(async () => {
        const order = await ProductionOrder.findByIdForUpdate(body.orderId);
        if (!order) return errorResponse('Production Order not found', 404);
        if (order.status !== 'InProduction') {
          return errorResponse('BOM materials can only be issued to an order in production', 409);
        }
        const requestId = String(body.consumptionRequestId || '').trim();
        if (order.materialsConsumedAt) {
          if (requestId && requestId === order.materialConsumptionRequestId) {
            return successResponse({ productionOrder: order }, 'BOM materials were already issued for this request');
          }
          return errorResponse('BOM materials have already been issued for this production order', 409);
        }
        if (!requestId || !Array.isArray(body.items) || body.items.length === 0 || !order.warehouseLocation) {
          return errorResponse('Provide consumption lines for all BOM items and a request ID', 400);
        }

        const fabricRequirements = (order.materialRequirements || []).filter((line) => line.stockItemType === 'Fabric');
        const trimRequirements = (order.materialRequirements || []).filter((line) => line.stockItemType === 'Trim');
        const allRequirements = [...fabricRequirements, ...trimRequirements];

        const submittedByReference = new Map();
        for (const submitted of body.items) {
          const key = `${submitted?.stockItemType}:${submitted?.stockItemId}`;
          if (submittedByReference.has(key)) return errorResponse('Duplicate BOM consumption references are not allowed', 400);
          submittedByReference.set(key, submitted);
        }

        // Validate that every BOM requirement has a matching submission
        for (const req of allRequirements) {
          const key = `${req.stockItemType}:${req.stockItemId}`;
          if (!submittedByReference.has(key)) {
            return errorResponse(`Missing consumption line for ${req.stockItemCode || req.stockItemId}`, 400);
          }
        }

        const lockedItems = new Map();
        let totalMaterialCost = 0;

        // Process trim requirements: validate, lock, cost, and deduct stock.
        for (const requirement of trimRequirements) {
          const key = `Trim:${requirement.stockItemId}`;
          const submitted = submittedByReference.get(key);
          const quantityConsumed = Number(submitted?.quantityConsumed);
          const wastageQuantity = Number(submitted?.wastageQuantity ?? 0);
          if (!submitted || !Number.isFinite(quantityConsumed) || quantityConsumed < requirement.requiredQuantity ||
            !Number.isFinite(wastageQuantity) || wastageQuantity < 0 ||
            Math.abs(quantityConsumed - requirement.requiredQuantity - wastageQuantity) > 0.000001) {
            return errorResponse(`Consumption for ${requirement.stockItemCode} must equal required material plus recorded wastage`, 400);
          }
          const trim = await TrimItem.findByIdForUpdate(requirement.stockItemId);
          if (!trim) return errorResponse(`BOM stock item ${requirement.stockItemCode} no longer exists`, 409);
          const available = getWarehouseStock(trim, 'currentStock', order.warehouseLocation);
          if (!Number.isFinite(available) || available < quantityConsumed) {
            return errorResponse(`Insufficient or inconsistent stock for ${requirement.stockItemCode} at ${order.warehouseLocation}`, 409);
          }
          const unitCost = Number(trim.unitCost || 0);
          if (!Number.isFinite(unitCost) || unitCost <= 0) {
            return errorResponse(`Material ${requirement.stockItemCode} has no valid unit cost. Configure inventory valuation before consuming stock.`, 409);
          }
          const lineCost = Math.round(quantityConsumed * unitCost * 100) / 100;
          totalMaterialCost += lineCost;
          lockedItems.set(key, {
            ...requirement,
            item: trim,
            type: 'Trim',
            quantityConsumed,
            wastageQuantity,
            unitCost,
            lineCost,
          });
        }

        // Process fabric requirements: validate and cost only.
        // Fabric stock is deducted at cutting-order allocation; production
        // consumption records the cost without deducting fabric stock again.
        for (const requirement of fabricRequirements) {
          const key = `Fabric:${requirement.stockItemId}`;
          const submitted = submittedByReference.get(key);
          const quantityConsumed = Number(submitted?.quantityConsumed);
          const wastageQuantity = Number(submitted?.wastageQuantity ?? 0);
          if (!submitted || !Number.isFinite(quantityConsumed) || quantityConsumed < requirement.requiredQuantity ||
            !Number.isFinite(wastageQuantity) || wastageQuantity < 0 ||
            Math.abs(quantityConsumed - requirement.requiredQuantity - wastageQuantity) > 0.000001) {
            return errorResponse(`Consumption for ${requirement.stockItemCode} must equal required material plus recorded wastage`, 400);
          }
          const fabric = await Fabric.findById(requirement.stockItemId);
          if (!fabric) return errorResponse(`BOM stock item ${requirement.stockItemCode} no longer exists`, 409);
          const unitCost = Number(fabric.averageCostPerMeter || 0);
          if (!Number.isFinite(unitCost) || unitCost <= 0) {
            return errorResponse(`Material ${requirement.stockItemCode} has no valid unit cost. Configure inventory valuation before consuming stock.`, 409);
          }
          const lineCost = Math.round(quantityConsumed * unitCost * 100) / 100;
          totalMaterialCost += lineCost;
          lockedItems.set(key, {
            ...requirement,
            item: fabric,
            type: 'Fabric',
            quantityConsumed,
            wastageQuantity,
            unitCost,
            lineCost,
          });
        }

        if (!Number.isFinite(totalMaterialCost) || totalMaterialCost <= 0) {
          return errorResponse('Total material cost is zero or invalid. Cannot post WIP journal without a valued consumption.');
        }

        // Deduct trim stock (fabric stock was already deducted at cutting allocation).
        for (const [key, entry] of lockedItems) {
          if (entry.type !== 'Trim') continue;
          const trim = entry.item;
          if (!adjustWarehouseStock(trim, 'currentStock', order.warehouseLocation, -entry.quantityConsumed)) {
            return errorResponse(`Stock balance changed for ${entry.stockItemCode}`, 409);
          }
          recordInventoryMovement(trim, {
            type: 'PRODUCTION_MATERIAL_CONSUMPTION',
            quantity: entry.quantityConsumed,
            unit: entry.unit,
            direction: 'OUT',
            referenceType: 'ProductionOrder',
            referenceId: order._id,
            referenceNumber: order.productionOrderNumber,
            sourceItemId: entry.stockItemCode,
            warehouseLocation: order.warehouseLocation,
            notes: `BOM requirement ${entry.requiredQuantity}; wastage ${entry.wastageQuantity}; request ${requestId}`,
          });
          await trim.save();
        }

        order.materialConsumptions = allRequirements.map((req) => {
          const entry = lockedItems.get(`${req.stockItemType}:${req.stockItemId}`);
          return {
            ...entry,
            consumptionRequestId: requestId,
            consumedAt: new Date(),
          };
        });
        order.materialsConsumedAt = new Date();
        order.materialConsumptionRequestId = requestId;
        // Track accumulated WIP cost on the production order so finished-goods
        // receipt can credit WIP with the actual accumulated material cost.
        order.accumulatedWipCost = Number(order.accumulatedWipCost || 0) + totalMaterialCost;
        await order.save();

        // Resolve company accounting mappings for production WIP/inventory accounts.
        const prodCompany = await getCompanyContext();
        const prodMappings = prodCompany && prodCompany.accountingMappings ? prodCompany.accountingMappings : {};
        const mappingErr = validateMappingsPresent(prodMappings, [
          'wipAccountCode',
          'inventoryAccountCode',
        ], 'production material consumption');
        if (mappingErr) return errorResponse(mappingErr, 409);

        const wipResult = await resolveAndValidateMapping(prodMappings, 'wipAccountCode', 'Asset');
        if (wipResult.error) return errorResponse(wipResult.error, 400);
        const inventoryResult = await resolveAndValidateMapping(prodMappings, 'inventoryAccountCode', 'Asset');
        if (inventoryResult.error) return errorResponse(inventoryResult.error, 400);

        // Post balanced WIP journal: Dr WIP / Cr Raw Materials. Shares the same
        // transaction as stock deduction — if journal posting fails, all writes
        // (stock, production order, journal) roll back together.
        const consumptionSourceKey = `PROD_MAT_CONSUMPTION:${order.productionOrderNumber}:${requestId}`;
        const { entry: matJournal } = await postBalancedJournalEntry({
          sourceKey: consumptionSourceKey,
          voucherType: 'ProductionMaterialConsumption',
          narration: `Material consumption for ${order.productionOrderNumber}`,
          referenceNumber: order.productionOrderNumber,
          postedBy: actor?.name || '',
          lines: [
            {
              accountCode: wipResult.account.code,
              accountName: wipResult.account.name,
              debit: totalMaterialCost,
              credit: 0,
              memo: `WIP - material consumption for ${order.productionOrderNumber}`,
            },
            {
              accountCode: inventoryResult.account.code,
              accountName: inventoryResult.account.name,
              debit: 0,
              credit: totalMaterialCost,
              memo: `Raw materials consumed for ${order.productionOrderNumber}`,
            },
          ],
        });
        order.materialConsumptionJournalId = matJournal._id;
        await order.save();

        return successResponse({ productionOrder: order }, 'BOM materials issued and consumption recorded');
      });
    }

    if (action === 'COMPLETE_FINISHING') {
      const order = await ProductionOrder.findByIdForUpdate(body.orderId);
      if (!order) return errorResponse('Production Order not found', 404);
      if (order.status !== 'FinishingStage' || order.finishingCompletedAt ||
        !Number.isSafeInteger(Number(order.completedQuantity)) || Number(order.completedQuantity) <= 0 ||
        Number(order.reworkPendingQuantity || 0) !== 0) {
        return errorResponse('Finishing can only be completed once for an order in the finishing stage', 409);
      }
      const checklist = body.finishingChecklist;
      const requiredChecks = ['steamIroning', 'taggingAndBarcode', 'polybagPackaged'];
      if (!checklist || requiredChecks.some((check) => checklist[check] !== true)) {
        return errorResponse('Complete steam ironing, barcode/tagging and polybag packing before final QC', 400);
      }
      order.finishingChecklist = Object.fromEntries(requiredChecks.map((check) => [check, true]));
      if (body.packingDetails && typeof body.packingDetails === 'object') {
        order.packingDetails = {
          cartonCount: Number(body.packingDetails.cartonCount || 0),
          piecesPerCarton: Number(body.packingDetails.piecesPerCarton || 0),
          packingListNumber: String(body.packingDetails.packingListNumber || '').trim(),
          buyerPackingNotes: String(body.packingDetails.buyerPackingNotes || '').trim(),
        };
      }
      order.finishingCompletedAt = new Date();
      order.status = 'FinalQCReady';
      await order.save();
      await AuditLog.create({
        userName: order.supervisor || '',
        action: 'UPDATE',
        module: 'Quality & Finishing',
        recordId: order.productionOrderNumber,
        description: `Finishing completed for ${order.productionOrderNumber}; ready for final QC`,
      });
      return successResponse({ productionOrder: order }, 'Finishing completed; order is ready for final QC');
    }

    if (action === 'COMPLETE_REWORK') {
      const order = await ProductionOrder.findByIdForUpdate(body.orderId);
      if (!order) return errorResponse('Production Order not found', 404);
      const pending = Number(order.reworkPendingQuantity || 0);
      const quantity = Number(body.quantity);
      if (order.status !== 'ReworkRequired' || !Number.isSafeInteger(pending) || pending <= 0 ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 || quantity > pending) {
        return errorResponse('Enter a positive whole-number quantity up to the pending rework amount', 400);
      }
      order.reworkPendingQuantity = pending - quantity;
      order.reworkCompletedQuantity = Number(order.reworkCompletedQuantity || 0) + quantity;
      order.reworkHistory = Array.isArray(order.reworkHistory) ? order.reworkHistory : [];
      order.reworkHistory.push({
        quantity,
        completedAt: new Date(),
        notes: String(body.notes || '').trim(),
      });
      if (order.reworkPendingQuantity === 0) {
        order.status = 'FinishingStage';
        order.finishingChecklist = {};
        order.finishingCompletedAt = null;
      }
      await order.save();
      await AuditLog.create({
        userName: order.supervisor || '',
        action: 'UPDATE',
        module: 'Quality & Finishing',
        recordId: order.productionOrderNumber,
        description: `Recorded ${quantity} reworked pieces for ${order.productionOrderNumber}`,
      });
      return successResponse({ productionOrder: order }, 'Rework progress recorded');
    }

    if (action === 'UPDATE_OPERATION_PROGRESS') {
      const { orderId, opIndex, completedIncrement } = body;
      const order = await ProductionOrder.findByIdForUpdate(orderId);
      if (!order) return errorResponse('Production Order not found', 404);
      if (order.status !== 'InProduction') {
        return errorResponse('Operation progress can only be updated while the order is in production', 409);
      }

      const operationIndex = Number(opIndex);
      const increment = Number(completedIncrement);
      if (!Number.isSafeInteger(operationIndex) || operationIndex < 0 ||
        !Array.isArray(order.operations) || !order.operations[operationIndex] ||
        !Number.isSafeInteger(increment) || increment <= 0) {
        return errorResponse('Select a valid operation and enter a positive whole-number progress increment', 400);
      }
      const operation = order.operations[operationIndex];
      const currentOperationPieces = Number(operation.completedPieces || 0);
      if (!Number.isSafeInteger(currentOperationPieces) || currentOperationPieces < 0) {
        return errorResponse('Current operation progress is invalid', 409);
      }
      const updatedPieces = currentOperationPieces + increment;
      const targetQuantity = Number(order.targetQuantity);
      if (!Number.isFinite(targetQuantity) || targetQuantity <= 0 || updatedPieces > targetQuantity) {
        return errorResponse('Operation progress cannot exceed the production order target', 409);
      }
      operation.completedPieces = updatedPieces;
      await order.save();

      return successResponse({ productionOrder: order }, 'Operation updated');
    }

    if (action === 'UPDATE_PRODUCTION_ORDER') {
      if (body.status !== undefined) {
        return errorResponse('Production status is controlled by production, finishing and quality workflows', 400);
      }
      const updates = pickFields(body, ['stitchingLine', 'supervisor', 'targetDate']);
      for (const field of ['stitchingLine', 'supervisor']) {
        if (updates[field] !== undefined) updates[field] = String(updates[field]).trim();
      }
      if (updates.targetDate !== undefined && updates.targetDate !== null &&
        (!Number.isFinite(Date.parse(updates.targetDate)))) {
        return errorResponse('Enter a valid production target date', 400);
      }
      const order = await updateRecord(ProductionOrder, body.orderId, updates);
      if (!order) return errorResponse('Production Order not found', 404);
      return successResponse({ productionOrder: order }, 'Production order updated');
    }

    if (action === 'DELETE_ORDER' || action === 'DELETE_PRODUCTION_ORDER') {
      const order = await ProductionOrder.findById(body.orderId);
      if (!order) return errorResponse('Production Order not found', 404);
      if (Number(order.completedQuantity || 0) > 0 || (order.dailyLogs || []).length > 0 ||
        Number(order.stockedFinishedGoodsQuantity || 0) > 0 || order.materialsConsumedAt ||
        (order.materialConsumptions || []).length > 0 || (order.reworkHistory || []).length > 0) {
        return errorResponse('A production order with output, material, rework or inventory history cannot be deleted', 409);
      }
      await ProductionOrder.deleteOne({ _id: order._id });
      return successResponse({ productionOrder: order }, 'Production order deleted');
    }

    return errorResponse('Invalid action', 400);
  } catch (error) {
    return fromError(error);
  }
}

export const GET = withAuthorization(getProduction, 'production');
export const POST = withAuthorization(postProduction, 'production', 'write');
