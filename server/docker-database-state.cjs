const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("./dist/generated/prisma/client");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

prisma.user
  .count()
  .then((count) => process.stdout.write(count === 0 ? "empty" : "initialized"))
  .catch((error) => {
    console.error("Could not check whether the database is seeded", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
