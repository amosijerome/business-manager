# BMOS Backend Setup Guide

This guide will help you set up the BMOS backend application with MySQL database and Prisma ORM.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 18 or higher
- **npm** (comes with Node.js)
- **MySQL** 8.0 or higher
- **Git** (for version control)

## Step 1: Install MySQL

### Windows
1. Download MySQL installer from [MySQL Downloads](https://dev.mysql.com/downloads/installer/)
2. Run the installer and follow the setup wizard
3. Choose "Developer Default" setup type
4. Set root password (remember this!)
5. Complete the installation

### macOS
```bash
brew install mysql
brew services start mysql
mysql_secure_installation
```

### Linux (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl start mysql
sudo mysql_secure_installation
```

## Step 2: Create Database

Open MySQL command line or MySQL Workbench and run:

```sql
CREATE DATABASE bmos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Optional: Create a dedicated user
CREATE USER 'bmos_user'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON bmos.* TO 'bmos_user'@'localhost';
FLUSH PRIVILEGES;
```

## Step 3: Install Dependencies

Navigate to the backend directory and install dependencies:

```bash
cd backend
npm install
```

This will install all required packages including Prisma, Express, and other dependencies.

## Step 4: Configure Environment Variables

1. Copy the example environment file:
```bash
cp .env.example .env
```

2. Edit the `.env` file with your configuration:

```env
# Environment
NODE_ENV=development

# Server
PORT=5000
API_PREFIX=/api

# Database - Update with your MySQL credentials
DATABASE_URL="mysql://root:your_mysql_password@localhost:3306/bmos"
# Or if you created a dedicated user:
# DATABASE_URL="mysql://bmos_user:your_password@localhost:3306/bmos"

# JWT Secrets - CHANGE THESE IN PRODUCTION!
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production-min-32-chars
JWT_REFRESH_SECRET=your-super-secret-refresh-key-change-this-in-production-min-32-chars
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# CORS - Frontend URL
CORS_ORIGIN=http://localhost:3000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# File Upload
MAX_FILE_SIZE=5242880
UPLOAD_DIR=./uploads

# Application
APP_NAME=BMOS
APP_URL=http://localhost:3000
```

**Important Notes:**
- Replace `your_mysql_password` with your actual MySQL password
- Change JWT secrets to long random strings (at least 32 characters)
- Never commit the `.env` file to version control

## Step 5: Generate Prisma Client

Generate the Prisma client based on your schema:

```bash
npm run prisma:generate
```

This creates the TypeScript types and database client for your schema.

## Step 6: Run Database Migrations

Create and apply database migrations:

```bash
npm run prisma:migrate
```

When prompted:
- Enter a migration name (e.g., "initial_setup")
- The migration will create all database tables

This command will:
- Create migration files
- Apply migrations to your database
- Generate Prisma Client

## Step 7: Seed the Database

Populate the database with initial data:

```bash
npm run prisma:seed
```

This will create:
- Demo business and branch
- 8 system roles (super_admin, business_owner, etc.)
- Permissions for all modules
- 2 demo users:
  - **Admin**: admin@demo.com / Password123!
  - **Sales**: sales@demo.com / Password123!
- Sample categories, products, customers, and suppliers
- Departments and positions

## Step 8: Start the Development Server

Start the server in development mode:

```bash
npm run dev
```

You should see:
```
✅ Database connected successfully
🚀 Server running on port 5000
📍 Environment: development
🔗 API URL: http://localhost:5000/api
💚 Health check: http://localhost:5000/health
```

## Step 9: Verify Installation

Test the API endpoints:

### Health Check
```bash
curl http://localhost:5000/health
```

Expected response:
```json
{
  "success": true,
  "message": "Server is healthy",
  "data": {
    "timestamp": "2024-08-25T...",
    "uptime": 5.123,
    "environment": "development"
  }
}
```

### API Base
```bash
curl http://localhost:5000/api
```

## Useful Commands

### Database Management

```bash
# Open Prisma Studio (visual database editor)
npm run prisma:studio

# Create a new migration
npm run prisma:migrate

# Reset database (WARNING: deletes all data)
npx prisma migrate reset

# View database schema
npx prisma db pull
```

### Development

```bash
# Start development server with auto-reload
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linter
npm run lint

# Run tests
npm test
```

## Troubleshooting

### Error: "Can't reach database server"

**Solution:**
1. Verify MySQL is running:
   ```bash
   # Windows
   net start MySQL80
   
   # macOS/Linux
   sudo systemctl status mysql
   ```
2. Check DATABASE_URL in `.env` file
3. Test MySQL connection:
   ```bash
   mysql -u root -p
   ```

### Error: "Access denied for user"

**Solution:**
1. Verify MySQL credentials in DATABASE_URL
2. Check user has correct permissions:
   ```sql
   SHOW GRANTS FOR 'bmos_user'@'localhost';
   ```

### Error: "Port 5000 is already in use"

**Solution:**
1. Change PORT in `.env` file to another port (e.g., 5001)
2. Or kill the process using port 5000:
   ```bash
   # Windows
   netstat -ano | findstr :5000
   taskkill /PID <PID> /F
   
   # macOS/Linux
   lsof -i :5000
   kill -9 <PID>
   ```

### Error: "JWT_SECRET must be at least 32 characters"

**Solution:**
Use a longer secret key in `.env` file. Generate one using:
```bash
# Generate random string
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Migration Errors

**Solution:**
1. Reset the database:
   ```bash
   npx prisma migrate reset
   ```
2. Run migrations again:
   ```bash
   npm run prisma:migrate
   ```

## Database Schema Overview

The BMOS database includes the following main entities:

### Authentication & Authorization
- Users, Roles, Permissions, UserRoles, RolePermissions

### Business Management
- Businesses, Branches

### Customers & Suppliers
- Customers, Suppliers

### Products & Inventory
- Categories, Products, Inventory, StockMovements, PurchaseOrders

### Sales Management
- Sales, Orders, Quotations (with their respective items)

### Financial Management
- Invoices, Payments, Expenses, ExpenseCategories

### Human Resources
- Departments, Positions, Employees, Attendance, LeaveRequests

### System
- Notifications, AuditLogs, SystemSettings

## Production Deployment

Before deploying to production:

1. **Update environment variables:**
   - Set `NODE_ENV=production`
   - Use strong, unique JWT secrets
   - Configure production database URL
   - Set appropriate CORS origins

2. **Build the application:**
   ```bash
   npm run build
   ```

3. **Run migrations on production database:**
   ```bash
   npm run prisma:migrate
   ```

4. **Start production server:**
   ```bash
   npm start
   ```

5. **Security checklist:**
   - [ ] Use HTTPS in production
   - [ ] Set strong JWT secrets
   - [ ] Configure rate limiting
   - [ ] Enable database backups
   - [ ] Set up error logging
   - [ ] Configure firewall rules
   - [ ] Use environment-specific database

## Next Steps

- Implement authentication routes
- Build business logic services
- Create API endpoints for each module
- Add unit and integration tests
- Set up API documentation (Swagger)
- Configure logging and monitoring

## Support

For issues or questions:
- Check the main README.md
- Review API documentation
- Check backend/src/types for TypeScript types
- Review Prisma schema in prisma/schema.prisma

---

**Happy Coding! 🚀**
