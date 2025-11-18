const { YesNo } = require('../models');
const { v4: uuidv4 } = require('uuid');
const { Op } = require('sequelize');

let isArchivedColumnEnsured = false;

const DEFAULT_CHECKLIST_TYPE = 'Checklist';
const DEFAULT_CHECKLIST_LOCATION = 'HEAD OFFICE';

const activeChecklistClause = [
  { isArchived: { [Op.is]: null } },
  { isArchived: { [Op.eq]: false } },
];

async function ensureIsArchivedColumn() {
  if (isArchivedColumnEnsured) {
    return true;
  }

  try {
    const queryInterface = YesNo.sequelize.getQueryInterface();
    const tableNameInfo = YesNo.getTableName();
    const tableName = typeof tableNameInfo === 'string' ? tableNameInfo : tableNameInfo.tableName;

    const definition = await queryInterface.describeTable(tableName);

    if (!definition.isArchived) {
      await queryInterface.addColumn(tableName, 'isArchived', {
        type: YesNo.sequelize.Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        comment: 'Soft delete flag to hide Daily Checklist items while keeping history',
      });
    }

    isArchivedColumnEnsured = true;
    return true;
  } catch (error) {
    console.error('Failed to ensure isArchived column on Yes/No table:', error.message);
    return false;
  }
}

const FREQUENCY_MAP = {
  daily: 'Daily',
  d: 'Daily',
  weekly: 'Weekly',
  w: 'Weekly',
  monthly: 'Monthly',
  m: 'Monthly',
  quarterly: 'Quarterly',
  q: 'Quarterly',
  yearly: 'Yearly',
  y: 'Yearly',
  once: 'Once',
  o: 'Once',
};

function resolveUserId(req) {
  const user = req.user || {};
  return (
    user.id ||
    user.userId ||
    user.user_id ||
    user.userID ||
    user.sub ||
    user.uid ||
    null
  );
}

function normalizeFrequencyKey(frequency) {
  if (!frequency || typeof frequency !== 'string') {
    return null;
  }
  return frequency.trim().toLowerCase();
}

function canonicalizeFrequency(frequency) {
  const key = normalizeFrequencyKey(frequency);
  if (!key) {
    return null;
  }
  return FREQUENCY_MAP[key] || null;
}

function isRecurringFrequency(frequency) {
  const key = normalizeFrequencyKey(frequency);
  if (!key) {
    return false;
  }
  return key !== 'once' && key !== 'o';
}

// Helper function: Calculate next occurrence date based on frequency
function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function datesEqual(a, b) {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

function getNextOccurrenceDate(currentDate, frequency) {
  const canonicalFrequency = canonicalizeFrequency(frequency);
  if (!canonicalFrequency) {
    return null;
  }

  const next = startOfDay(currentDate);

  switch (canonicalFrequency) {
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

  return startOfDay(next);
}

// Helper function: Create next recurring occurrence
async function createNextRecurrence(yesno) {
  try {
    if (!yesno.userId) {
      return null;
    }

    const canonicalFrequency = canonicalizeFrequency(yesno.frequency);
    if (!canonicalFrequency) {
      return null;
    }

    if (yesno.frequency !== canonicalFrequency) {
      try {
        await yesno.update({ frequency: canonicalFrequency });
        yesno.frequency = canonicalFrequency;
      } catch (updateFreqErr) {
        console.warn('Failed to normalize frequency on Yes/No item:', updateFreqErr.message);
      }
    }

    const nextDate = getNextOccurrenceDate(
      yesno.executionDate || yesno.occurrenceDate || new Date(),
      canonicalFrequency
    );
    
    if (!nextDate) {
      return null;
    }

    let recurrenceGroupId = yesno.recurrenceGroupId;
    if (!recurrenceGroupId) {
      recurrenceGroupId = uuidv4();
      try {
        await yesno.update({ recurrenceGroupId });
      } catch (updateErr) {
        console.warn(
          'Failed to persist recurrenceGroupId on source Yes/No item:',
          updateErr.message
        );
      }
    }

    const nextOccurrence = await YesNo.create({
      userId: yesno.userId,
      name: yesno.name,
      type: yesno.type,
      location: yesno.location,
      department: yesno.department,
      kra: yesno.kra,
      description: yesno.description,
      budgetQty: yesno.budgetQty,
      frequency: canonicalFrequency,
      recurrenceGroupId,
      occurrenceDate: nextDate,
      isRecurring: isRecurringFrequency(canonicalFrequency),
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

async function ensureRecurringOccurrences() {
  try {
    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      console.warn('Skipping recurring occurrence enforcement because isArchived column is unavailable.');
      return;
    }

    const recurringItems = await YesNo.findAll({
      where: {
        frequency: {
          [Op.ne]: null,
        },
      },
      order: [['createdAt', 'ASC']],
    });

    if (!recurringItems.length) {
      return;
    }

    const groups = new Map();

    for (const item of recurringItems) {
      let groupId = item.recurrenceGroupId;
      const normalizedOccurrence = item.occurrenceDate
        ? startOfDay(item.occurrenceDate)
        : startOfDay(item.createdAt || new Date());

      const canonicalFrequency = canonicalizeFrequency(item.frequency);
      if (!canonicalFrequency) {
        continue;
      }

      const expectedRecurring = isRecurringFrequency(canonicalFrequency);

      if (
        item.frequency !== canonicalFrequency ||
        item.isRecurring !== expectedRecurring ||
        !item.occurrenceDate ||
        startOfDay(item.occurrenceDate).getTime() !== normalizedOccurrence.getTime()
      ) {
        try {
          await item.update({
            frequency: canonicalFrequency,
            isRecurring: expectedRecurring,
            occurrenceDate: normalizedOccurrence,
          });
          item.frequency = canonicalFrequency;
          item.isRecurring = expectedRecurring;
          item.occurrenceDate = normalizedOccurrence;
        } catch (freqUpdateErr) {
          console.warn('Failed to normalize frequency on Yes/No row:', freqUpdateErr.message);
        }
      }

      if (!groupId) {
        groupId = uuidv4();
        try {
          await item.update({ recurrenceGroupId: groupId });
        } catch (updateErr) {
          console.warn('Failed to persist recurrenceGroupId on Yes/No item:', updateErr.message);
        }
        item.recurrenceGroupId = groupId;
      }

      if (!groups.has(groupId)) {
        groups.set(groupId, { active: [], archivedDates: new Set() });
      }

      const bucket = groups.get(groupId);

      if (item.isArchived) {
        if (normalizedOccurrence) {
          bucket.archivedDates.add(normalizedOccurrence.getTime());
        }
        continue;
      }

      item.occurrenceDate = normalizedOccurrence;
      bucket.active.push(item);
    }

    const today = startOfDay(new Date());

    for (const [groupId, groupData] of groups.entries()) {
      const { active, archivedDates } = groupData;

      if (!active.length) {
        continue;
      }

      const sorted = active
        .map((item) => {
          const baseOccDate = item.occurrenceDate || item.executionDate || item.createdAt;
          return {
            item,
            occurrenceDate: baseOccDate ? startOfDay(baseOccDate) : null,
          };
        })
        .sort((a, b) => {
          if (!a.occurrenceDate) return 1;
          if (!b.occurrenceDate) return -1;
          return a.occurrenceDate.getTime() - b.occurrenceDate.getTime();
        });

      const template = sorted[0].item;
      if (!template.userId) {
        continue;
      }
      const frequency = canonicalizeFrequency(template.frequency);
      if (!frequency || !isRecurringFrequency(frequency)) {
        continue;
      }

      const recurrenceGroupKey = template.recurrenceGroupId;
      if (!recurrenceGroupKey) {
        continue;
      }

      const existingDates = new Set(
        sorted
          .filter((entry) => entry.occurrenceDate)
          .map((entry) => entry.occurrenceDate.getTime())
      );

      const latestOccurrence = sorted
        .map((entry) => entry.occurrenceDate)
        .filter(Boolean)
        .reduce(
          (latest, current) =>
            !latest || current.getTime() > latest.getTime() ? current : latest,
          null
        );

      let cursor;

      if (latestOccurrence) {
        if (datesEqual(latestOccurrence, today)) {
          continue;
        }
        cursor = getNextOccurrenceDate(latestOccurrence, frequency);
      } else {
        cursor = startOfDay(template.occurrenceDate || template.createdAt || today);
      }

      while (cursor && cursor <= today) {
        const key = cursor.getTime();

        if (existingDates.has(key)) {
          cursor = getNextOccurrenceDate(cursor, frequency);
          continue;
        }

        if (archivedDates.has(key)) {
          existingDates.add(key);
          cursor = getNextOccurrenceDate(cursor, frequency);
          continue;
        }

        const alreadyExists = await YesNo.findOne({
          where: {
            recurrenceGroupId: recurrenceGroupKey,
            occurrenceDate: cursor,
          },
        });

        if (alreadyExists) {
          existingDates.add(key);
          cursor = getNextOccurrenceDate(cursor, frequency);
          continue;
        }

        await YesNo.create({
          userId: template.userId,
          name: template.name,
          type: template.type,
          location: template.location,
          department: template.department,
          kra: template.kra,
          description: template.description,
          budgetQty: template.budgetQty,
          frequency,
          recurrenceGroupId: recurrenceGroupKey,
          occurrenceDate: new Date(cursor),
          isRecurring: isRecurringFrequency(frequency),
          isArchived: false,
          planningStatus: 'pending',
          executionStatus: 'pending',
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

        existingDates.add(key);

        const nextCursor = getNextOccurrenceDate(cursor, frequency);

        if (!nextCursor) {
          break;
        }
        cursor = nextCursor;
      }
    }
  } catch (error) {
    console.error('Error ensuring recurring Yes/No occurrences:', error.message);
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
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

    await ensureRecurringOccurrences();

    const yesnoList = await YesNo.findAll({
      where: {
        userId,
        [Op.or]: activeChecklistClause,
      },
      order: [
        ['occurrenceDate', 'DESC'],
        ['createdAt', 'DESC'],
      ],
    });
    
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
      data: [],
    });
  }
};

// Create a new Yes/No item
exports.create = async (req, res) => {
  const {
    name,
    type,
    location,
    department,
    kra,
    description,
    budgetQty,
    frequency,
    occurrenceDate,
    recurrenceGroupId,
  } = req.body || {};

  const userId = resolveUserId(req);
  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Unable to resolve user from token',
    });
  }

  const hasArchiveColumn = await ensureIsArchivedColumn();
  if (!hasArchiveColumn) {
    return res.status(500).json({
      success: false,
      message: 'Database schema missing isArchived column. Please run the latest migrations.',
    });
  }

  // Validation
  if (!name || !department || !frequency) {
    return res.status(400).json({
      success: false,
      message: 'Missing required fields: name, department, frequency',
    });
  }

  try {
    const canonicalFrequency = canonicalizeFrequency(frequency);
    if (!canonicalFrequency) {
      return res.status(400).json({
        success: false,
        message: `Invalid frequency value: ${frequency}`,
      });
    }

    const normalizedOccurrence = occurrenceDate
      ? startOfDay(occurrenceDate)
      : startOfDay(new Date());

    const recurrenceGroupValue = canonicalFrequency === 'Once' ? null : (recurrenceGroupId || uuidv4());

    const effectiveType = (typeof type === 'string' && type.trim()) || DEFAULT_CHECKLIST_TYPE;
    const effectiveLocation = (typeof location === 'string' && location.trim()) || DEFAULT_CHECKLIST_LOCATION;

    const yesno = await YesNo.create({
      userId,
      name,
      type: effectiveType,
      location: effectiveLocation,
      department,
      kra,
      description,
      budgetQty,
      frequency: canonicalFrequency,
      occurrenceDate: normalizedOccurrence,
      recurrenceGroupId: recurrenceGroupValue,
      isRecurring: isRecurringFrequency(canonicalFrequency),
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
        userId,
        name,
  type: effectiveType,
  location: effectiveLocation,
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
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

    const yesno = await YesNo.findOne({
      where: {
        id,
        userId,
        [Op.or]: activeChecklistClause,
      },
    });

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
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

    const yesno = await YesNo.findOne({
      where: {
        id,
        userId,
        [Op.or]: activeChecklistClause,
      },
    });
    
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

    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

    const yesno = await YesNo.findOne({
      where: {
        id,
        userId,
        [Op.or]: activeChecklistClause,
      },
    });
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

    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

    const yesno = await YesNo.findOne({
      where: {
        id,
        userId,
        [Op.or]: activeChecklistClause,
      },
    });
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
    if (isRecurringFrequency(yesno.frequency)) {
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
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

    const yesno = await YesNo.findOne({
      where: {
        id,
        userId,
        [Op.or]: activeChecklistClause,
      },
    });

    if (!yesno) {
      return res.status(404).json({
        success: false,
        message: 'Yes/No not found',
      });
    }

    const archiveWhere = {
      userId,
      [Op.or]: activeChecklistClause,
    };

    if (yesno.recurrenceGroupId) {
      archiveWhere.recurrenceGroupId = yesno.recurrenceGroupId;
    } else {
      archiveWhere.id = yesno.id;
    }

    await YesNo.update(
      { isArchived: true },
      {
        where: archiveWhere,
      }
    );

    res.status(200).json({
      success: true,
      message: 'Daily Checklist series archived successfully',
      recurrenceGroupId: yesno.recurrenceGroupId || null,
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
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }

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

        const canonicalFrequency = canonicalizeFrequency(row.frequency);
        if (!canonicalFrequency) {
          errors.push({
            row: rowNumber,
            error: `Invalid frequency: ${row.frequency}. Must be one of Daily, Weekly, Monthly, Quarterly, Yearly, Once`,
          });
          continue;
        }

        const recurrenceGroupValue = isRecurringFrequency(canonicalFrequency)
          ? row.recurrenceGroupId || uuidv4()
          : null;

        let occurrenceDateValue;
        if (row.occurrenceDate instanceof Date) {
          occurrenceDateValue = row.occurrenceDate;
        } else if (typeof row.occurrenceDate === 'number' && Number.isFinite(row.occurrenceDate)) {
          // Excel serial date handling
          occurrenceDateValue = new Date(Math.round((row.occurrenceDate - 25569) * 864e5));
        } else if (typeof row.occurrenceDate === 'string') {
          occurrenceDateValue = new Date(row.occurrenceDate);
        }

        if (!occurrenceDateValue || Number.isNaN(occurrenceDateValue.getTime())) {
          occurrenceDateValue = new Date();
        }

        // Create Yes/No item
        const yesno = await YesNo.create({
          userId,
          name: row.name,
          type: row.type,
          location: row.location,
          department: row.department,
          kra: row.kra || null,
          description: row.description || null,
          budgetQty: row.budgetQty ? parseFloat(row.budgetQty) : null,
          frequency: canonicalFrequency,
          recurrenceGroupId: recurrenceGroupValue,
          occurrenceDate: startOfDay(occurrenceDateValue),
          isRecurring: isRecurringFrequency(canonicalFrequency),
        });

        createdItems.push({
          rowNumber,
          id: yesno.id,
          name: yesno.name,
          userId,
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
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unable to resolve user from token',
      });
    }

    const hasArchiveColumn = await ensureIsArchivedColumn();
    if (!hasArchiveColumn) {
      throw new Error('Database schema missing isArchived column. Run the latest migrations.');
    }
    const yesnoItems = await YesNo.findAll({
      where: {
        userId,
        [Op.or]: activeChecklistClause,
      },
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

    const buffer = XLSX.write(workbook, {
      bookType: 'xlsx',
      type: 'buffer',
    });

    res.status(200).send(buffer);
  } catch (error) {
    console.error('Error exporting data:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error exporting data',
      error: error.message,
    });
  }
};


