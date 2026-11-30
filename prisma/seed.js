import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');
  const passwordHash = await bcrypt.hash('Password123!', 12);
  
  await prisma.user.upsert({
    where: { phone: '+251912139760' },
    update: {},
    create: {
      codedId: 'A-001', 
      role: 'admin', 
      fullName: 'Admin User', 
      phone: '+251912139760', 
      passwordHash, 
      tradeLicenseNo: 'ADMIN', 
      tradeLicenseFile: 'x', 
      tinNo: 'ADMIN', 
      tinFile: 'x',
      location: 'Adama', 
      status: 'verified'
    }
  });
  
  console.log('✅ Admin Account Created!');
  console.log('Phone: +251912139760');
  console.log('Password: Password123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
