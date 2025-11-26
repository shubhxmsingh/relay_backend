const { DataTypes } = require('sequelize');
const sequelize = require('../config/sequelize');

const YesNo = sequelize.define('YesNo', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true,
    comment: 'Owner of this Yes/No entry',
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    comment: 'Yes/No Name/Subject',
  },
  type: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'Checklist',
    comment: 'Type of Yes/No',
  },
  location: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'HEAD OFFICE',
    comment: 'Location',
  },
  department: {
    type: DataTypes.STRING,
    allowNull: false,
    comment: 'Department',
  },
  kra: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Key Result Area',
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Description',
  },
  budgetQty: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    comment: 'Budgeted Quantity',
  },
  frequency: {
    type: DataTypes.STRING,
    allowNull: false,
    comment: 'Frequency (Daily, Alternate, Weekly, Monthly, Quarterly, Yearly, Custom, Once)',
  },
  customDays: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Comma separated weekday indexes for Custom frequency (0=Sunday)',
  },
  recurrenceGroupId: {
    type: DataTypes.UUID,
    allowNull: true,
    comment: 'Groups recurring Yes/No items together (same series)',
  },
  occurrenceDate: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'Date of this occurrence (used for recurring items)',
  },
  isRecurring: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    comment: 'Whether this is a recurring item',
  },
  isArchived: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    comment: 'Soft delete flag so manually removed items stay hidden',
  },
  // Planning Stage
  plannedFromTime: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Planned start time (HH:MM AM/PM)',
  },
  plannedToTime: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Planned end time (HH:MM AM/PM)',
  },
  planningStatus: {
    type: DataTypes.ENUM('pending', 'saved'),
    defaultValue: 'pending',
    comment: 'Planning status: pending or saved',
  },
  // Execution Stage
  actualSubject: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Actual subject completed during execution',
  },
  actualFromTime: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Actual start time (HH:MM AM/PM)',
  },
  actualToTime: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Actual end time (HH:MM AM/PM)',
  },
  plannedQty: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    comment: 'Planned Quantity',
  },
  actualQty: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    comment: 'Actual Quantity',
  },
  qtyDifference: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    comment: 'Difference between planned and actual qty',
  },
  marks: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Marks or notes for execution',
  },
  executionStatus: {
    type: DataTypes.ENUM('pending', 'in-progress', 'completed'),
    defaultValue: 'pending',
    comment: 'Execution status',
  },
  yesStatus: {
    type: DataTypes.BOOLEAN,
    defaultValue: null,
    comment: 'Mark as Yes',
  },
  noStatus: {
    type: DataTypes.BOOLEAN,
    defaultValue: null,
    comment: 'Mark as No',
  },
  executionDate: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'Date of execution',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  updatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'YesNo',
  timestamps: true,
  comment: 'Yes/No Planning and Execution Records',
  indexes: [{ fields: ['userId'] }],
});

module.exports = YesNo;
