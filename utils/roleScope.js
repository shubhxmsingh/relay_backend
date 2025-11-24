const aggregateScopes = (roles = []) => {
  const scope = {
    department: {
      view: new Set(),
      create: new Set(),
      edit: new Set(),
      delete: new Set(),
    },
    project: {
      view: new Set(),
      create: new Set(),
      edit: new Set(),
      delete: new Set(),
    },
    global: {
      view: false,
      create: false,
      edit: false,
      delete: false,
    },
    user: {
      view: new Set(),
      create: new Set(),
      edit: new Set(),
      delete: new Set(),
    },
  };

  const normalizeId = (value) =>
    value ? String(value).trim().toLowerCase() : null;

  roles.forEach((role) => {
    const permName = role?.permission?.name?.toLowerCase?.();
    if (!permName) return;
    const normalizedPerm = ["view", "create", "edit", "delete"].includes(
      permName
    )
      ? permName
      : null;

    if (normalizedPerm) {
      const managedId = normalizeId(role.managed_user_id);
      if (managedId) {
        scope.user[normalizedPerm].add(managedId);
      }

      let scoped = false;
      const deptId = normalizeId(role.department_id);
      if (deptId) {
        scope.department[normalizedPerm].add(deptId);
        scoped = true;
      }

      const projectId = normalizeId(role.project_id);
      if (projectId) {
        scope.project[normalizedPerm].add(projectId);
        scoped = true;
      }

      if (!scoped) {
        scope.global[normalizedPerm] = true;
      }
    }
  });

  return scope;
};

module.exports = {
  aggregateScopes,
};
