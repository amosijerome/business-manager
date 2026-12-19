import dotenv from 'dotenv'
import { PrismaClient } from '@prisma/client'
import { hashPassword } from '../src/utils/password'
import { PLATFORM_PERMISSIONS } from '../src/services/platform.catalog'

dotenv.config()

const prisma = new PrismaClient()

async function main() {
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.PLATFORM_ADMIN_PASSWORD
  const fullName = process.env.PLATFORM_ADMIN_NAME?.trim()

  if (!email || !password || !fullName) {
    throw new Error('Set PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD, and PLATFORM_ADMIN_NAME before bootstrapping.')
  }
  if (password.length < 12) {
    throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 12 characters.')
  }

  const permissions = await Promise.all(PLATFORM_PERMISSIONS.map((permission) =>
    prisma.platformPermission.upsert({
      where: { key: permission.key },
      create: permission,
      update: { description: permission.description },
    })
  ))

  const admin = await prisma.platformAdmin.upsert({
    where: { email },
    create: { email, fullName, passwordHash: await hashPassword(password) },
    update: { fullName, passwordHash: await hashPassword(password), status: 'active' },
  })

  await prisma.platformAdminPermission.createMany({
    data: permissions.map((permission) => ({
      platformAdminId: admin.id,
      permissionId: permission.id,
    })),
    skipDuplicates: true,
  })

  console.log(`Platform administrator ${email} is ready with all platform permissions.`)
}

main()
  .catch((error: unknown) => {
    console.error('Platform administrator bootstrap failed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
