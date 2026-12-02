const bcrypt = require('bcrypt'); // 🟢 MUST BE 'bcrypt', NOT 'bcryptjs'
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Password123!', 10);
  const adminPhone = process.env.ADMIN_PHONE || '+251912139760';

  await prisma.user.upsert({
    where: { phone: adminPhone },
    update: { 
        password: passwordHash, 
        role: 'Admin', 
        status: 'Approved' 
    },
    create: {
      name: 'System Admin',
      phone: adminPhone,
      password: passwordHash,
      role: 'Admin', 
      status: 'Approved',
      tradeLicense: 'ADMIN-LIC-001', 
      tinNumber: '0000000000', 
      city: 'Adama', 
    }
  });
  console.log('✅ Admin Account Approved & Synchronized!');
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
