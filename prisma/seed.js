// prisma/seed.js
// Run with: npm run db:seed
import { PrismaClient } from "../src/generated/prisma/index.js";
import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({
  adapter,
  log:
    process.env.NODE_ENV === "development"
      ? ["query", "error", "warn"]
      : ["error"],
});
 

async function main() {
  console.log('🌱 Seeding database...');

  // Create admin
  const adminPassword = await bcrypt.hash('admin123', 12);
  const admin = await prisma.user.upsert({
    where:  { email: 'admin@hotel.com' },
    update: {},
    create: { firstName: 'Hotel', lastName: 'Admin', email: 'admin@hotel.com', phone: '08000000000', password: adminPassword, role: 'admin' }
  });
  console.log('✅ Admin created:', admin.email);

  // Create receptionist
  const recepPassword = await bcrypt.hash('recep123', 12);
  const recep = await prisma.user.upsert({
    where:  { email: 'receptionist@hotel.com' },
    update: {},
    create: { firstName: 'Front', lastName: 'Desk', email: 'receptionist@hotel.com', phone: '08011111111', password: recepPassword, role: 'receptionist' }
  });
  console.log('✅ Receptionist created:', recep.email);

  // Create sample rooms
  const rooms = [
    { roomNumber: '101', type: 'single',  floor: 1, pricePerNight: 15000, maxOccupancy: 1, amenities: ['WiFi', 'AC', 'TV'],                    description: 'Cozy single room' },
    { roomNumber: '102', type: 'double',  floor: 1, pricePerNight: 25000, maxOccupancy: 2, amenities: ['WiFi', 'AC', 'TV'],                    description: 'Comfortable double room' },
    { roomNumber: '201', type: 'deluxe',  floor: 2, pricePerNight: 40000, maxOccupancy: 2, amenities: ['WiFi', 'AC', 'TV', 'Mini-Bar'],        description: 'Spacious deluxe room with city view' },
    { roomNumber: '202', type: 'deluxe',  floor: 2, pricePerNight: 40000, maxOccupancy: 2, amenities: ['WiFi', 'AC', 'TV', 'Mini-Bar'],        description: 'Spacious deluxe room with pool view' },
    { roomNumber: '301', type: 'suite',   floor: 3, pricePerNight: 80000, maxOccupancy: 3, amenities: ['WiFi', 'AC', 'TV', 'Mini-Bar', 'Jacuzzi'], description: 'Luxury suite with panoramic view' },
    { roomNumber: '401', type: 'presidential', floor: 4, pricePerNight: 150000, maxOccupancy: 4, amenities: ['WiFi', 'AC', 'TV', 'Mini-Bar', 'Jacuzzi', 'Butler Service'], description: 'Presidential suite — the finest experience' }
  ];

  for (const room of rooms) {
    await prisma.room.upsert({
      where:  { roomNumber: room.roomNumber },
      update: {},
      create: room
    });
  }
  console.log(`✅ ${rooms.length} rooms seeded`);

  console.log('\n🎉 Seed complete!');
  console.log('   Admin login     → admin@hotel.com / admin123');
  console.log('   Receptionist    → receptionist@hotel.com / recep123');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
