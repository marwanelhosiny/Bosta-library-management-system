const pool = require('./database');
const bcrypt = require('bcryptjs');

async function seed() {
  const client = await pool.connect();
  try {
    console.log(' Seeding database...');

    // Seed admin user
    const hashedPassword = await bcrypt.hash('admin123', 10);
    await client.query(`
      INSERT INTO users (name, email, password, role)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (email) DO NOTHING
    `, ['Admin User', 'admin@library.com', hashedPassword, 'admin']);

    // Seed sample books
    const books = [
      ['Clean Code', 'Robert C. Martin', '978-0132350884', 5, 'A1-01'],
      ['The Pragmatic Programmer', 'Andrew Hunt', '978-0201616224', 3, 'A1-02'],
      ['Design Patterns', 'Gang of Four', '978-0201633610', 4, 'A1-03'],
      ['Introduction to Algorithms', 'Thomas H. Cormen', '978-0262033848', 2, 'B2-01'],
      ['The Mythical Man-Month', 'Frederick P. Brooks', '978-0201835953', 3, 'A2-01'],
    ];

    for (const [title, author, isbn, qty, shelf] of books) {
      await client.query(`
        INSERT INTO books (title, author, isbn, available_quantity, shelf_location)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (isbn) DO NOTHING
      `, [title, author, isbn, qty, shelf]);
    }

    // Seed sample borrowers
    const borrowers = [
      ['Marwan Mohammed', 'maro@example.com'],
      ['Nada Tarek', 'nada@example.com'],
      ['Mikel Corleony', 'mikel@example.com'],
    ];

    for (const [name, email] of borrowers) {
      await client.query(`
        INSERT INTO borrowers (name, email)
        VALUES ($1, $2)
        ON CONFLICT (email) DO NOTHING
      `, [name, email]);
    }

    console.log(' Seed completed successfully');
    console.log('   → Admin credentials: admin@library.com / admin123');
  } catch (err) {
    console.error(' Seeding failed:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
