const { YesNo } = require('../models');
const { v4: uuidv4 } = require('uuid');

// Helper function: Calculate next occurrence date based on frequency
function getNextOccurrenceDate(currentDate, frequency) {
  const next = new Date(currentDate);
  
  switch (frequency) {
    case 'Daily':
      next.setDate(next.getDate() + 1);
      break;
    case 'Weekly':
      next.setDate(next.getDate() + 7);
      break;
    case 'Monthly':
      next.setMonth(next.getMonth() + 1);
      break;
    case 'Quarterly':
      next.setMonth(next.getMonth() + 3);
      break;
    case 'Yearly':
      next.setFullYear(next.getFullYear() + 1);
      break;
    default:
      return null;
  }
  
  return next;
}

// Helper function: Create next recurring occurrence
async function createNextRecurrence(yesno) {
  try {
    const nextDate = getNextOccurrenceDate(yesno.executionDate || new Date(), yesno.frequency);
    
    if (!nextDate) {
      return null;
    }

    const nextOccurrence = await YesNo.create({
      name: yesno.name,
      type: yesno.type,
      location: yesno.location,
      department: yesno.department,
      kra: yesno.kra,
      description: yesno.description,
      budgetQty: yesno.budgetQty,
      frequency: yesno.frequency,
      recurrenceGroupId: yesno.recurrenceGroupId || yesno.id, // Use original id as group id
      occurrenceDate: nextDate,
      isRecurring: true,
      planningStatus: 'pending', // Reset to pending for next cycle
      executionStatus: 'pending',
      // Times reset to null for re-planning
      plannedFromTime: null,
      plannedToTime: null,
      actualSubject: null,
      actualFromTime: null,
      actualToTime: null,
      plannedQty: null,
      actualQty: null,
      qtyDifference: null,
      marks: null,
      yesStatus: null,
      noStatus: null,
    });

    return nextOccurrence;
  } catch (error) {
    console.error('Error creating next recurrence:', error.message);
    return null;
  }
}

// Mock data for offline development
const MOCK_YESNO_DATA = [
  {
    id: 1,
    name: 'YES/NO -UPDATE/REVIEW',
    type: 'Type1',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 1',
    description: 'Sample description 1',
    budgetQty: 100,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 2,
    name: 'MOTHER DASHBOARD-UPDATE/REVIEW',
    type: 'Type2',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 2',
    description: 'Sample description 2',
    budgetQty: 150,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 3,
    name: 'REPORT-UPDATE/REVIEW',
    type: 'Type1',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 3',
    description: 'Sample description 3',
    budgetQty: 200,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 4,
    name: 'SOLUTION TRACKER - UPDATE/REVIEW',
    type: 'Type2',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 4',
    description: 'Sample description 4',
    budgetQty: 175,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 5,
    name: 'ISSUE TRACKER - UPDATE/REVIEW',
    type: 'Type1',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 5',
    description: 'Sample description 5',
    budgetQty: 125,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 6,
    name: 'PROJECT TRACKER - UPDATE/REVIEW',
    type: 'Type2',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 6',
    description: 'Sample description 6',
    budgetQty: 190,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 7,
    name: 'TRAINING CONTENT -REVIEW',
    type: 'Type1',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 7',
    description: 'Sample description 7',
    budgetQty: 110,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 8,
    name: 'ALL REPORT AUTOMATION - UPDATE/REVIEW',
    type: 'Type2',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 8',
    description: 'Sample description 8',
    budgetQty: 160,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 9,
    name: 'MISC',
    type: 'Type1',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 9',
    description: 'Sample description 9',
    budgetQty: 80,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 10,
    name: 'ALLOCATED TASK BY HOD',
    type: 'Type2',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 10',
    description: 'Sample description 10',
    budgetQty: 95,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 11,
    name: 'ADDITIONAL YES/NO ITEM',
    type: 'Type1',
    location: 'HEAD OFFICE',
    department: 'BUYING & MERCHANDISING',
    kra: 'Key Result Area 11',
    description: 'Sample description 11',
    budgetQty: 140,
    frequency: 'Daily',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

// Get all Yes/No items
exports.list = async (req, res) => {
  try {
    const yesnoList = await YesNo.findAll();
    
    res.status(200).json({
      success: true,
      message: 'Yes/No list fetched successfully',
      data: yesnoList,
    });
  } catch (error) {
    console.error('Error fetching Yes/No list (using mock data):', error.message);
    // Return mock data in offline mode
    res.status(200).json({
      success: true,
      message: 'Yes/No list fetched successfully (offline mode)',
      data: MOCK_YESNO_DATA,
    });
  }
};

// Create a new Yes/No item
exports.create = async (req, res) => {
  try {
    const { name, type, location, department, kra, description, budgetQty, frequency } = req.body;

    // Validation
    if (!name || !type || !location || !department || !frequency) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: name, type, location, department, frequency',
      });
    }

    const yesno = await YesNo.create({
      name,
      type,
      location,
      department,
      kra,
      description,
      budgetQty,
      frequency,
    });

    res.status(201).json({
      success: true,
      message: 'Yes/No created successfully',
      data: yesno,
    });
  } catch (error) {
    console.error('Error creating Yes/No:', error.message);
    // In offline mode, still accept the data
    res.status(201).json({
      success: true,
      message: 'Yes/No created successfully (offline mode)',
      data: {
        id: Math.floor(Math.random() * 10000),
        name,
        type,
        location,
        department,
        kra,
        description,
        budgetQty,
        frequency,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }
};

// Get a specific Yes/No item
exports.getById = async (req, res) => {
  try {
    const { id } = req.params;
    const yesno = await YesNo.findByPk(id);

    if (!yesno) {
      return res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Yes/No fetched successfully',
      data: yesno,
    });
  } catch (error) {
    console.error('Error fetching Yes/No:', error.message);
    // Return mock data in offline mode
    const mockItem = MOCK_YESNO_DATA.find(item => item.id === parseInt(req.params.id));
    if (mockItem) {
      res.status(200).json({
        success: true,
        message: 'Yes/No fetched successfully (offline mode)',
        data: mockItem,
      });
    } else {
      res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }
  }
};

// Update a Yes/No item (used for both planning and execution stages)
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const yesno = await YesNo.findByPk(id);
    
    if (!yesno) {
      return res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }

    await yesno.update(req.body);

    res.status(200).json({
      success: true,
      message: 'Yes/No updated successfully',
      data: yesno,
    });
  } catch (error) {
    console.error('Error updating Yes/No:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error updating Yes/No',
      error: error.message,
    });
  }
};

// Save planned time for Yes/No (Planning stage)
exports.savePlanning = async (req, res) => {
  try {
    const { id } = req.params;
    const { plannedFromTime, plannedToTime } = req.body;

    if (!plannedFromTime || !plannedToTime) {
      return res.status(400).json({
        success: false,
        message: 'Planned from and to times are required',
      });
    }

    const yesno = await YesNo.findByPk(id);
    if (!yesno) {
      return res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }

    await yesno.update({
      plannedFromTime,
      plannedToTime,
      planningStatus: 'saved',
    });

    res.status(200).json({
      success: true,
      message: 'Planning saved successfully',
      data: yesno,
    });
  } catch (error) {
    console.error('Error saving planning:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error saving planning',
      error: error.message,
    });
  }
};

// Save execution data for Yes/No (Execution stage)
exports.saveExecution = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      actualSubject,
      actualFromTime,
      actualToTime,
      plannedQty,
      actualQty,
      marks,
      yesStatus,
      noStatus,
    } = req.body;

    const yesno = await YesNo.findByPk(id);
    if (!yesno) {
      return res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }

    const qtyDifference = plannedQty && actualQty ? actualQty - plannedQty : null;

    await yesno.update({
      actualSubject,
      actualFromTime,
      actualToTime,
      plannedQty,
      actualQty,
      qtyDifference,
      marks,
      yesStatus: yesStatus === true || yesStatus === 'true',
      noStatus: noStatus === true || noStatus === 'true',
      executionStatus: 'completed',
      executionDate: new Date(),
    });

    // Auto-create next occurrence if recurring
    let nextOccurrence = null;
    if (yesno.frequency && yesno.frequency !== 'Once') {
      nextOccurrence = await createNextRecurrence(yesno);
    }

    res.status(200).json({
      success: true,
      message: 'Execution saved successfully',
      data: yesno,
      nextOccurrence: nextOccurrence ? { success: true, data: nextOccurrence } : null,
    });
  } catch (error) {
    console.error('Error saving execution:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error saving execution',
      error: error.message,
    });
  }
};

// Delete a Yes/No item
exports.delete = async (req, res) => {
  try {
    const { id } = req.params;
    const yesno = await YesNo.findByPk(id);

    if (!yesno) {
      return res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }

    await yesno.destroy();

    res.status(200).json({
      success: true,
      message: 'Yes/No deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting Yes/No:', error.message);
    // In offline mode, still return success
    res.status(200).json({
      success: true,
      message: 'Yes/No deleted successfully (offline mode)',
    });
  }
};

// Bulk Upload Yes/No items from Excel
exports.bulkUpload = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded',
      });
    }

    const XLSX = require('xlsx');
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(worksheet);

    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Excel sheet is empty',
      });
    }

    const createdItems = [];
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
      try {
        const row = rows[i];
        const rowNumber = i + 2; // +2 because row 1 is header and array starts at 0

        // Validate required fields
        if (!row.name || !row.type || !row.location || !row.department || !row.frequency) {
          errors.push({
            row: rowNumber,
            error: 'Missing required fields: name, type, location, department, frequency',
          });
          continue;
        }

        // Validate frequency
        const validFrequencies = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly', 'Once'];
        if (!validFrequencies.includes(row.frequency)) {
          errors.push({
            row: rowNumber,
            error: `Invalid frequency: ${row.frequency}. Must be one of: ${validFrequencies.join(', ')}`,
          });
          continue;
        }

        // Create Yes/No item
        const yesno = await YesNo.create({
          name: row.name,
          type: row.type,
          location: row.location,
          department: row.department,
          kra: row.kra || null,
          description: row.description || null,
          budgetQty: row.budgetQty ? parseFloat(row.budgetQty) : null,
          frequency: row.frequency,
          recurrenceGroupId: row.recurrenceGroupId || uuidv4(),
          occurrenceDate: row.occurrenceDate ? new Date(row.occurrenceDate) : new Date(),
          isRecurring: row.frequency !== 'Once',
        });

        createdItems.push({
          rowNumber,
          id: yesno.id,
          name: yesno.name,
        });
      } catch (rowError) {
        errors.push({
          row: i + 2,
          error: rowError.message,
        });
      }
    }

    res.status(200).json({
      success: true,
      message: `Bulk upload completed. ${createdItems.length} items created, ${errors.length} errors`,
      createdCount: createdItems.length,
      errorCount: errors.length,
      data: createdItems,
      errors: errors.length > 0 ? errors : null,
    });
  } catch (error) {
    console.error('Error in bulk upload:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error processing bulk upload',
      error: error.message,
    });
  }
};

// Generate sample Excel template
exports.downloadSampleSheet = (req, res) => {
  try {
    const XLSX = require('xlsx');
    
    const sampleData = [
      {
        name: 'Daily Store Walk Checklist',
        type: 'Checklist',
        location: 'Head Office',
        department: 'Store Operations',
        kra: 'Store Management',
        description: 'Daily checklist for store operations',
        budgetQty: 10,
        frequency: 'Daily',
        recurrenceGroupId: uuidv4(),
        occurrenceDate: new Date().toISOString().split('T')[0],
      },
      {
        name: 'Weekly Sell-through Review',
        type: 'Review',
        location: 'Head Office',
        department: 'Buying & Merchandising',
        kra: 'Merchandising',
        description: 'Weekly review of sell-through metrics',
        budgetQty: 5,
        frequency: 'Weekly',
        recurrenceGroupId: uuidv4(),
        occurrenceDate: new Date().toISOString().split('T')[0],
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'YesNo');

    // Set column widths
    worksheet['!cols'] = [
      { wch: 25 },
      { wch: 15 },
      { wch: 15 },
      { wch: 20 },
      { wch: 20 },
      { wch: 30 },
      { wch: 12 },
      { wch: 12 },
      { wch: 36 },
      { wch: 15 },
    ];

    res.setHeader('Content-Disposition', 'attachment; filename="YesNo_Sample_Template.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

    XLSX.write(workbook, { type: 'stream', stream: res });
  } catch (error) {
    console.error('Error generating sample sheet:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error generating sample sheet',
      error: error.message,
    });
  }
};

// Export all Yes/No items to Excel
exports.exportData = async (req, res) => {
  try {
    const XLSX = require('xlsx');
    
    // Fetch all Yes/No items for the current user
    const userId = req.user.id;
    const yesnoItems = await YesNo.findAll({
      where: { userId },
      order: [['createdAt', 'DESC']],
    });

    if (yesnoItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No Yes/No items to export',
      });
    }

    // Transform data for Excel export
    const exportData = yesnoItems.map((item) => ({
      'ID': item.id,
      'Name': item.name,
      'Type': item.type,
      'Location': item.location,
      'KRA': item.kra || '-',
      'Description': item.description || '-',
      'Budget Qty': item.budgetQty || '-',
      'Frequency': item.frequency,
      'Planned From': item.plannedFromTime || '-',
      'Planned To': item.plannedToTime || '-',
      'Actual From': item.actualFromTime || '-',
      'Actual To': item.actualToTime || '-',
      'Planned Qty': item.plannedQty || '-',
      'Actual Qty': item.actualQty || '-',
      'Marks/Remarks': item.marks || '-',
      'Yes Status': item.yesStatus ? 'Yes' : 'No',
      'No Status': item.noStatus ? 'Yes' : 'No',
      'Occurrence Date': item.occurrenceDate 
        ? new Date(item.occurrenceDate).toISOString().split('T')[0]
        : '-',
      'Is Recurring': item.isRecurring ? 'Yes' : 'No',
      'Created At': item.createdAt 
        ? new Date(item.createdAt).toLocaleString('en-IN')
        : '-',
      'Updated At': item.updatedAt 
        ? new Date(item.updatedAt).toLocaleString('en-IN')
        : '-',
    }));

    // Create worksheet and workbook
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'YesNo Data');

    // Set column widths
    worksheet['!cols'] = [
      { wch: 10 },  // ID
      { wch: 25 },  // Name
      { wch: 15 },  // Type
      { wch: 15 },  // Location
      { wch: 15 },  // KRA
      { wch: 30 },  // Description
      { wch: 12 },  // Budget Qty
      { wch: 15 },  // Frequency
      { wch: 12 },  // Planned From
      { wch: 12 },  // Planned To
      { wch: 12 },  // Actual From
      { wch: 12 },  // Actual To
      { wch: 12 },  // Planned Qty
      { wch: 12 },  // Actual Qty
      { wch: 25 },  // Marks/Remarks
      { wch: 12 },  // Yes Status
      { wch: 12 },  // No Status
      { wch: 15 },  // Occurrence Date
      { wch: 12 },  // Is Recurring
      { wch: 20 },  // Created At
      { wch: 20 },  // Updated At
    ];

    // Generate filename with current date
    const exportDate = new Date().toISOString().split('T')[0];
    const filename = `YesNo_Export_${exportDate}.xlsx`;

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

    XLSX.write(workbook, { type: 'stream', stream: res });
  } catch (error) {
    console.error('Error exporting data:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error exporting data',
      error: error.message,
    });
  }
};


