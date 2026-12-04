module.exports = {
  registrarLog: async function (db, tenantId, userId, action, entity, entityId, details, { obrigatorio = false } = {}) {
    try {
      await db.query(
        `INSERT INTO audit_logs (tenant_id, user_id, action, entity, entity_id, details) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [tenantId, userId || null, action, entity, entityId, details]
      );
    } catch (error) {
      if (obrigatorio) throw error;
      console.error("Falha ao gravar log de auditoria:", error);
    }
  }
};
