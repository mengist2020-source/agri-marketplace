const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('⏳ Seeding database... Please wait.');
  
  // 1. Hash the password (12 rounds is secure)
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Password123!', 12);
  const adminPhone = process.env.ADMIN_PHONE || '+251912139760';

  // 2. Create or Update the Admin User
  const admin = await prisma.user.upsert({
    where: { phone: adminPhone },
    update: {
      password: passwordHash,
      role: 'Admin' // Force role to Admin
    },
    create: {
      name: 'System Admin',
      phone: adminPhone,
      password: passwordHash,
      role: 'Admin', 
      tradeLicense: 'ADMIN-LIC-001', 
      tinNumber: '0000000000', // 10 digits exactly
      city: 'Adama', 
    }
  });

  console.log('✅ Admin Account Successfully Created/Synchronized!');
  console.log(`📱 Phone: ${adminPhone}`);
  console.log(`🔑 Password: ${process.env.ADMIN_PASSWORD || 'Password123!'}`);
}

main()
  .catch((e) => {
    console.error('❌ Seed failed with error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
