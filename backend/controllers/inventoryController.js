const mongoose = require('mongoose');
const InventoryItem = require('../models/InventoryItem');

/**
 * Constructs an Error instance with an explicit HTTP status code.
 *
 * @param {string} message - Human-readable error message.
 * @param {number} statusCode - HTTP status code.
 * @returns {Error & { statusCode: number }} Configured error instance.
 */
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Checks whether Mongoose currently holds an active database connection.
 *
 * @returns {boolean} True when connected.
 */
const isDatabaseConnected = () => mongoose.connection.readyState === 1;

/**
 * Retrieves all medical inventory items sorted with low-stock alerts first,
 * followed alphabetically by item name.
 *
 * @route   GET /api/inventory
 * @access  Private (Nurse, Admin)
 * @async
 * @function getAllInventoryItems
 * @param {import('express').Request} _req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const getAllInventoryItems = async (_req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const docs = await InventoryItem.find().sort({ itemName: 1 });
    const items = docs
      .map((doc) => doc.toJSON())
      .sort((a, b) => {
        if (a.isLowStock !== b.isLowStock) {
          return a.isLowStock ? -1 : 1;
        }
        return a.itemName.localeCompare(b.itemName);
      });

    return res.status(200).json({
      success: true,
      count: items.length,
      data: {
        items,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Creates a new medical supply item in global inventory.
 *
 * @route   POST /api/inventory
 * @access  Private (Admin only)
 * @async
 * @function createInventoryItem
 * @param {import('express').Request} req - Express request object.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const createInventoryItem = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const {
      itemName,
      sku = '',
      unit = 'pcs',
      globalStockCount,
      safetyThresholdLimit,
      unitPrice,
    } = req.body;

    if (
      !itemName ||
      globalStockCount === undefined ||
      safetyThresholdLimit === undefined ||
      unitPrice === undefined
    ) {
      return next(
        createHttpError(
          'itemName, globalStockCount, safetyThresholdLimit, and unitPrice are required',
          400
        )
      );
    }

    const existing = await InventoryItem.findOne({
      itemName: { $regex: new RegExp(`^${String(itemName).trim()}$`, 'i') },
    });
    if (existing) {
      return next(
        createHttpError('An inventory item with this name already exists', 409)
      );
    }

    const created = await InventoryItem.create({
      itemName: String(itemName).trim(),
      sku: String(sku || '').trim(),
      unit: String(unit || 'pcs').trim(),
      globalStockCount: Number(globalStockCount),
      safetyThresholdLimit: Number(safetyThresholdLimit),
      unitPrice: Number(unitPrice),
    });

    return res.status(201).json({
      success: true,
      message: 'Inventory item added successfully',
      data: {
        item: created.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Adjusts or restocks an existing inventory item's `globalStockCount`
 * (accepting either a relative `adjustment` delta or an explicit `globalStockCount`),
 * preventing negative stock levels (SRS REQ-INV-002).
 *
 * @route   PATCH /api/inventory/:id/adjust
 * @access  Private (Admin only)
 * @async
 * @function adjustInventoryStock
 * @param {import('express').Request} req - Express request object containing `:id`.
 * @param {import('express').Response} res - Express response object.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 * @returns {Promise<import('express').Response|void>}
 */
const adjustInventoryStock = async (req, res, next) => {
  try {
    if (!isDatabaseConnected()) {
      return next(
        createHttpError(
          'Database connection unavailable. Please configure MONGO_URI and retry.',
          503
        )
      );
    }

    const item = await InventoryItem.findById(req.params.id);
    if (!item) {
      return next(createHttpError('Inventory item not found', 404));
    }

    const { adjustment, globalStockCount, safetyThresholdLimit, unitPrice } = req.body;

    if (adjustment === undefined && globalStockCount === undefined) {
      return next(
        createHttpError(
          'Provide either a numeric adjustment delta or a target globalStockCount',
          400
        )
      );
    }

    let nextStock = item.globalStockCount;

    if (adjustment !== undefined) {
      const delta = Number(adjustment);
      if (!Number.isFinite(delta)) {
        return next(createHttpError('Invalid stock adjustment value', 400));
      }
      nextStock = Number(item.globalStockCount) + delta;
    } else {
      const explicitCount = Number(globalStockCount);
      if (!Number.isFinite(explicitCount)) {
        return next(createHttpError('Invalid globalStockCount value', 400));
      }
      nextStock = explicitCount;
    }

    if (nextStock < 0) {
      return next(
        createHttpError('Stock adjustment would result in negative inventory', 400)
      );
    }

    item.globalStockCount = nextStock;

    if (safetyThresholdLimit !== undefined) {
      const parsedThreshold = Number(safetyThresholdLimit);
      if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0) {
        return next(createHttpError('Invalid safetyThresholdLimit value', 400));
      }
      item.safetyThresholdLimit = parsedThreshold;
    }

    if (unitPrice !== undefined) {
      const parsedPrice = Number(unitPrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        return next(createHttpError('Invalid unitPrice value', 400));
      }
      item.unitPrice = parsedPrice;
    }

    await item.save();

    return res.status(200).json({
      success: true,
      message: `Stock updated for ${item.itemName}`,
      data: {
        item: item.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAllInventoryItems,
  createInventoryItem,
  adjustInventoryStock,
};
