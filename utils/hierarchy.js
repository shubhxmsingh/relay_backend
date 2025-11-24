const { Op } = require("sequelize");
const { User } = require("../models");

/**
 * Collect subordinate user identifiers up to the specified depth.
 * Returns a Map keyed by userId (as string) with the hierarchy level (1-based).
 *
 * Level 1 indicates direct reports (L1/L2 manager match),
 * Level 2 indicates reports of your direct reports, and so on.
 */
async function collectSubordinateMap(rootUserId, maxDepth = 2) {
  if (!rootUserId) return new Map();

  const visited = new Set([String(rootUserId)]);
  let currentLevelIds = [rootUserId];
  const subordinateMap = new Map();

  for (let level = 1; level <= maxDepth; level += 1) {
    if (!currentLevelIds.length) break;

    const rows = await User.findAll({
      where: {
        [Op.or]: [
          { l1_manager_id: currentLevelIds },
          { l2_manager_id: currentLevelIds },
        ],
      },
      attributes: ["id"],
    });

    const nextLevelIds = [];
    rows.forEach((record) => {
      const id = record?.id;
      if (!id) return;
      const key = String(id);
      if (visited.has(key)) return;
      visited.add(key);
      subordinateMap.set(key, level);
      nextLevelIds.push(id);
    });

    currentLevelIds = nextLevelIds;
  }

  return subordinateMap;
}

module.exports = {
  collectSubordinateMap,
};
