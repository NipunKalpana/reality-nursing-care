const mongoose = require('mongoose');

const consumableLineSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: [true, 'Consumable item reference is required'],
    },
    itemName: {
      type: String,
      required: [true, 'Consumable item name is required'],
      trim: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity used is required'],
      min: [1, 'Consumable quantity must be at least 1'],
    },
    unitPrice: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: [0, 'Unit price cannot be negative'],
    },
    subtotal: {
      type: Number,
      required: [true, 'Line subtotal is required'],
      min: [0, 'Subtotal cannot be negative'],
    },
  },
  { _id: false }
);

/**
 * Mongoose Schema representing a patient clinical billing invoice and POS settlement
 * record with dynamic base service charge, consumables total, and nurse route charge.
 */
const PAYMENT_METHODS = ['Cash', 'Bank Transfer'];
const PAYMENT_STATUSES = ['Unpaid', 'Slip Uploaded', 'Paid'];

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: [true, 'Appointment reference is required'],
      unique: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    baseServiceCharge: {
      type: Number,
      default: 1500,
      min: [0, 'Base service charge cannot be negative'],
    },
    consumablesTotal: {
      type: Number,
      default: 0,
      min: [0, 'Consumables total cannot be negative'],
    },
    clinicServiceFee: {
      type: Number,
      default: 1500,
      min: [0, 'Total service fee cannot be negative'],
    },
    nurseRouteCharge: {
      type: Number,
      default: 0,
      min: [0, 'Nurse route charge cannot be negative'],
    },
    consumablesUsed: {
      type: [consumableLineSchema],
      default: [],
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total invoice amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    paymentMethod: {
      type: String,
      enum: {
        values: PAYMENT_METHODS,
        message: 'Payment method must be Cash or Bank Transfer',
      },
      default: 'Cash',
    },
    paymentStatus: {
      type: String,
      enum: {
        values: PAYMENT_STATUSES,
        message: 'Payment status must be Unpaid, Slip Uploaded, or Paid',
      },
      default: 'Unpaid',
    },
    paymentSlipUrl: {
      type: String,
      trim: true,
      default: null,
    },
    transferReference: {
      type: String,
      trim: true,
      maxlength: [120, 'Transfer reference cannot exceed 120 characters'],
      default: '',
    },
    slipUploadedAt: {
      type: Date,
      default: null,
    },
    isPaidLock: {
      type: Boolean,
      default: false,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * Recomputes consumable line subtotals, consumablesTotal, clinicServiceFee
 * (baseServiceCharge + consumablesTotal), and totalAmount (clinicServiceFee + nurseRouteCharge)
 * prior to validation.
 */
invoiceSchema.pre('validate', function () {
  let calcConsumablesTotal = 0;
  if (Array.isArray(this.consumablesUsed)) {
    this.consumablesUsed = this.consumablesUsed.map((line) => {
      const qty = Number(line.quantity) || 0;
      const price = Number(line.unitPrice) || 0;
      const subtotal = Number((qty * price).toFixed(2));
      calcConsumablesTotal += subtotal;
      return {
        ...line,
        subtotal,
      };
    });
  }

  this.consumablesTotal = Number(calcConsumablesTotal.toFixed(2));
  const baseCharge = Number(this.baseServiceCharge ?? 1500);
  const routeCharge = Number(this.nurseRouteCharge ?? 0);
  this.clinicServiceFee = Number((baseCharge + this.consumablesTotal).toFixed(2));
  this.totalAmount = Number((this.clinicServiceFee + routeCharge).toFixed(2));
  if (this.isPaidLock) {
    this.paymentStatus = 'Paid';
  }
});

const Invoice = mongoose.model('Invoice', invoiceSchema);

module.exports = Invoice;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
module.exports.PAYMENT_STATUSES = PAYMENT_STATUSES;
