import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('⏳ Seeding database... Please wait.');
  
  // 1. Hash the password
  const passwordHash = await bcrypt.hash('Password123!', 12);
  
  // 2. Create or Update the Admin User
  const admin = await prisma.user.upsert({
    where: { phone: '+251912139760' },
    update: {
      // If the user exists, force these values to ensure they can log in
      passwordHash: passwordHash,
      status: 'verified',
      role: 'admin',
      codedId: 'A-001'
    },
    create: {
      // If the user doesn't exist, create them from scratch
      codedId: 'A-001', 
      role: 'admin', 
      fullName: 'Admin User', 
      phone: '+251912139760', 
      passwordHash: passwordHash, 
      tradeLicenseNo: 'ADMIN-001', 
      tradeLicenseFile: 'dummy-path.pdf', 
      tinNo: 'TIN-001', 
      tinFile: 'dummy-path.pdf',
      location: 'Adama', 
      status: 'verified'
    }
  });

  console.log('✅ Admin Account Successfully Created/Synchronized!');
  console.log('📱 Phone: +251912139760');
  console.log('🔑 Password: Password123!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed with error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
