import { PrismaService } from '../prisma/prisma.service';
import { ACTIVIDADES_PERMISSIONS } from '../modules/actividades/permissions.catalog';

const ADMIN_ROLE_NAME = 'Administrador';

/**
 * Crea permisos faltantes del catálogo. Un permiso NUEVO se otorga al rol
 * Administrador (si ya existe) solo en el momento de crearlo: no se re-sincronizan
 * permisos que alguien haya quitado desde la UI.
 */
export async function ensureActividadesPermissions(prisma: PrismaService) {
  const adminRole = await prisma.accessRole.findUnique({ where: { name: ADMIN_ROLE_NAME } });
  for (const p of ACTIVIDADES_PERMISSIONS) {
    const existing = await prisma.permission.findUnique({ where: { key: p.key } });
    if (existing) continue;
    const created = await prisma.permission.create({
      data: {
        key: p.key,
        name: p.name,
        description: p.description,
        groupKey: p.groupKey,
      },
    });
    if (adminRole) {
      await prisma.rolePermission.createMany({
        data: [{ roleId: adminRole.id, permissionId: created.id }],
        skipDuplicates: true,
      });
    }
  }
}
