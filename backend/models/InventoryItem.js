const mongoose = require('mongoose');

/**
 * Mongoose Schema representing medical supplies and field bag consumables
 * tracked at Reality Nursing Care Center (SRS REQ-INV-001 & REQ-INV-002).
 */
const inventoryItemSchema = new mongoose.Schema(
  {
    itemName: {
      type: String,
      required: [true, 'Item name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Item name must be at least 2 characters long'],
      maxlength: [120, 'Item name cannot exceed 120 characters'],
    },
    sku: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [50, 'SKU cannot exceed 50 characters'],
      default: '',
    },
    unit: {
      type: String,
      trim: true,
      maxlength: [30, 'Unit cannot exceed 30 characters'],
      default: 'pcs',
    },
    globalStockCount: {
      type: Number,
      required: [true, 'Global stock count is required'],
      min: [0, 'Global stock count cannot be negative'],
    },
    safetyThresholdLimit: {
      type: Number,
      required: [true, 'Safety threshold limit is required'],
      min: [0, 'Safety threshold limit cannot be negative'],
    },
    unitPrice: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: [0, 'Unit price cannot be negative'],
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  }
);

/**
 * Virtual flag indicating whether stock has reached or fallen below the
 * configured safety threshold limit.
 */
inventoryItemSchema.virtual('isLowStock').get(function () {
  return Number(this.globalStockCount) <= Number(this.safetyThresholdLimit);
});

const InventoryItem = mongoose.model('InventoryItem', inventoryItemSchema);

module.exports = InventoryItem;
