#  Hotel Management System — Backend API

Built with **Node.js + Express + PostgreSQL (Neon) + Prisma + Paystack**

---

##  Project Structure

```
hotel-backend/
├── config/
│   └── db.js              # Prisma client singleton
├── controllers/
│   ├── authController.js      # Register, login, staff creation
│   ├── bookingController.js   # All booking logic + Paystack
│   ├── guestController.js     # Guest CRUD + dashboard stats
│   └── roomController.js      # Room CRUD + availability
├── middleware/
│   └── auth.js                # JWT protect + role authorize
├── prisma/
│   ├── schema.prisma          # All DB models & relations
│   └── seed.js                # Seed admin, staff & rooms
├── routes/
│   └── index.js               # All API routes
├── utils/
│   ├── helpers.js             # Booking ref, nights, totals
│   └── paystack.js            # Paystack API wrapper
├── .env.example
├── package.json
└── server.js
```

---

##  Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Edit `.env` and fill in:

- `PORT`= localhost port
- `JWT_SECRET`= any strong random string
- `JWT_EXPIRE`= 1d
- `PAYSTACK_SECRET_KEY`= from your Paystack dashboard
- `PAYSTACK_PUBLIC_KEY`= from your Paystack dashboard
- `PAYSTACK_BASE_URL`= https://api.paystack.co
- `FRONTEND_URL`=where your frontend is hosted
- `DATABASE_URL` = your Neon PostgreSQL connection string
- `NODE_ENV` = development || production


> **Get a free PostgreSQL database:** Go to [neon.tech](https://neon.tech), create a project, and copy the connection string into `DATABASE_URL`.

### 3. Set up the database
```bash
# Generate Prisma client
npx prisma generate

# Push schema to Neon (creates all tables)
npx prisma migrate dev --name init

# Seed with sample data (admin, receptionist, 6 rooms)
npm run db:seed
```

### 4. Run the server
```bash
# Development (with auto-restart)
npm run dev

# Production
npm start
```

### 5. Explore your database visually
```bash
npm run db:studio   # Opens Prisma Studio at http://localhost:5555
```

---

##  Authentication

All protected routes require:
```
Authorization: Bearer <your_jwt_token>
```

### Roles
| Role            | Access                                           |
|-----------------|--------------------------------------------------|
| `guest`         | Register, book online, view own bookings         |
| `receptionist`  | Create/manage rooms, guest bookings, check-in/out|
| `admin`         | Full access including staff creation             |

**Default seed credentials:**
- Admin → `admin@hotel.com` / `admin123`
- Receptionist → `receptionist@hotel.com` / `recep123`

---

##  API Reference

### AUTH
| Method | Endpoint                  | Access    | Description               |
|--------|---------------------------|-----------|---------------------------|
| POST   | `/api/auth/register`      | Public    | Guest self-registration   |
| POST   | `/api/auth/login`         | Public    | Login (all roles)         |
| GET    | `/api/auth/me`            | Protected | Get current user          |
| POST   | `/api/auth/create-staff`  | Admin     | Create receptionist/admin |

**Register Body:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john@example.com",
  "phone": "08012345678",
  "password": "securepassword",
  "idType": "national_id",
  "idNumber": "NIN123456",
  "address": "123 Main St, Lagos"
}
```

---

### ROOMS
| Method | Endpoint                   | Access             | Description           |
|--------|----------------------------|--------------------|-----------------------|
| GET    | `/api/rooms`               | Public             | List all rooms        |
| GET    | `/api/rooms/:id`           | Public             | Get room details      |
| GET    | `/api/rooms/availability`  | Public             | Check available rooms |
| POST   | `/api/rooms`               | Receptionist/Admin | Create room           |
| PUT    | `/api/rooms/:id`           | Receptionist/Admin | Update room           |
| PATCH  | `/api/rooms/:id/status`    | Receptionist/Admin | Update room status    |
| DELETE | `/api/rooms/:id`           | Admin              | Deactivate room       |

**Availability Query Params:**
```
GET /api/rooms/availability?checkIn=2024-12-01&checkOut=2024-12-05&type=suite
```

**Create Room Body:**
```json
{
  "roomNumber": "201",
  "type": "deluxe",
  "floor": 2,
  "pricePerNight": 25000,
  "maxOccupancy": 2,
  "amenities": ["WiFi", "AC", "TV", "Mini-Bar"],
  "description": "Spacious deluxe room with city view"
}
```

**Room Types:** `single` | `double` | `suite` | `deluxe` | `presidential`

---

### BOOKINGS

#### 🌐 Online Booking Flow (Guest)
| Method | Endpoint                       | Access | Description                   |
|--------|--------------------------------|--------|-------------------------------|
| POST   | `/api/bookings/online`         | Guest  | Create booking + get pay link |
| POST   | `/api/bookings/verify-payment` | Guest  | Verify Paystack payment       |

**Step 1 — Create booking:**
```json
POST /api/bookings/online
{
  "roomId": "uuid-here",
  "checkInDate": "2024-12-10",
  "checkOutDate": "2024-12-14",
  "adults": 2,
  "children": 0,
  "specialRequests": "High floor preferred"
}
```
**Response includes** `paymentUrl` — redirect guest to this URL to complete payment.

**Step 2 — After payment:**
```json
POST /api/bookings/verify-payment
{ "reference": "HTL-20241210-A3F2B1" }
```

####  Receptionist Booking
```json
POST /api/bookings/receptionist
{
  "guestId": "uuid-here",
  "roomId": "uuid-here",
  "checkInDate": "2024-12-10",
  "checkOutDate": "2024-12-12",
  "adults": 1,
  "paymentMethod": "cash",
  "amountPaid": 50000
}
```
**Payment Methods:** `cash` | `transfer` | `card_terminal` | `paystack`

#### Check-In / Check-Out
```
PATCH /api/bookings/:id/checkin      → Receptionist/Admin
PATCH /api/bookings/:id/checkout     → Receptionist/Admin
PATCH /api/bookings/:id/cancel       → Guest (own) or Receptionist/Admin
```

**Checkout body (optional extra charges):**
```json
{
  "additionalCharges": 5000,
  "paymentMethod": "cash",
  "amountPaid": 5000
}
```

#### List Bookings
```
GET /api/bookings?status=checked_in&page=1&limit=20
GET /api/bookings?from=2024-12-01&to=2024-12-31
```

---

### GUESTS
| Method | Endpoint                        | Access             | Description             |
|--------|---------------------------------|--------------------|-------------------------|
| GET    | `/api/guests`                   | Receptionist/Admin | List all guests         |
| POST   | `/api/guests`                   | Receptionist/Admin | Register guest manually |
| GET    | `/api/guests/:id`               | Receptionist/Admin | Guest + booking history |
| PUT    | `/api/guests/:id`               | Receptionist/Admin | Update guest info       |
| GET    | `/api/guests/dashboard/stats`   | Receptionist/Admin | Dashboard stats         |

**Dashboard Stats Response:**
```json
{
  "totalGuests": 145,
  "totalBookings": 312,
  "checkedInToday": 8,
  "checkoutsToday": 5,
  "pendingPayments": 12,
  "totalRevenue": 4850000
}
```

---

### PAYSTACK WEBHOOK
```
POST /api/bookings/webhook/paystack
```
Configure this URL in your Paystack dashboard under **Settings → Webhooks**.
It auto-confirms bookings when payment succeeds, with HMAC signature verification.

---

##  Payment Flow Summary

```
Guest → POST /bookings/online
      ← gets paymentUrl (Paystack)
Guest → pays on Paystack
      → Paystack calls webhook (auto-confirm)
      OR
Guest → POST /bookings/verify-payment (manual confirm)
```

---

##  Booking Status Flow

```
pending → confirmed → checked_in → checked_out
        ↘ cancelled
        ↘ no_show
```

## 💳 Payment Status Flow
```
unpaid → partial → paid
       → refunded
```

---

##  Database Scripts

| Command              | Description                              |
|----------------------|------------------------------------------|
| `npm run db:generate`| Generate Prisma client from schema       |
| `npm run db:push`    | Push schema to Neon (create all tables)  |
| `npm run db:migrate` | Create a tracked migration               |
| `npm run db:seed`    | Seed admin, receptionist & sample rooms  |
| `npm run db:studio`  | Open Prisma Studio GUI                   |

---

##  Quick Test with curl

```bash
# Register a guest
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Ada","lastName":"Obi","email":"ada@test.com","phone":"08011111111","password":"password123"}'

# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ada@test.com","password":"password123"}'

# Check room availability
curl "http://localhost:5000/api/rooms/availability?checkIn=2024-12-10&checkOut=2024-12-14"
```