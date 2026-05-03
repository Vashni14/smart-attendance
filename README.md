# 🎓 Smart QR Attendance System — AWS Serverless

A full-stack cloud-based attendance management system using QR codes, built on AWS serverless architecture.

## ✨ Features
- 📱 QR-based attendance marking (time-limited, tamper-proof)
- 🔐 Secure login with Amazon Cognito (student / teacher / admin roles)
- 📧 Email notification to student when attendance is marked (AWS SES)
- 📊 Attendance % calculator with low-attendance warnings (<75%)
- 🏫 HOD Admin dashboard — view all classes, all students, full reports
- 📄 Export attendance as PDF report (per lecture / per student)
- ⚡ 100% serverless — zero server management, scales automatically

## 🏗️ AWS Architecture

```
Browser (S3 Static Site)
    │
    ├── Amazon Cognito       → Authentication (login/signup)
    │
    └── API Gateway (REST)
            │
            ├── POST /generate-qr      → Lambda → DynamoDB
            ├── POST /mark-attendance  → Lambda → DynamoDB + SES (email)
            ├── GET  /get-attendance   → Lambda → DynamoDB
            ├── GET  /get-stats        → Lambda → DynamoDB (% calculator)
            └── GET  /admin-report     → Lambda → DynamoDB (HOD view)
```

## 📁 Project Structure

```
attendance-system/
├── frontend/
│   ├── index.html           ← Login page
│   ├── pages/
│   │   ├── student.html     ← Student dashboard (scan QR, view history, %)
│   │   ├── teacher.html     ← Teacher dashboard (generate QR, view class)
│   │   └── admin.html       ← HOD/Admin dashboard (all classes report)
│   ├── css/
│   │   └── styles.css       ← Shared stylesheet
│   └── js/
│       ├── config.js        ← ⚠️ PUT YOUR AWS VALUES HERE
│       ├── auth.js          ← Cognito login/signup logic
│       ├── student.js       ← Student page logic
│       ├── teacher.js       ← Teacher page logic
│       ├── admin.js         ← Admin page logic
│       └── pdf.js           ← PDF export logic
├── lambda/
│   ├── generateQR.js        ← Lambda: create lecture + QR
│   ├── markAttendance.js    ← Lambda: mark + send email via SES
│   ├── getAttendance.js     ← Lambda: fetch records
│   ├── getStats.js          ← Lambda: calculate attendance %
│   └── adminReport.js       ← Lambda: HOD full report
├── docs/
│   └── aws-setup.md         ← Complete AWS console setup guide
└── README.md
```

## 🚀 Setup Instructions

### Step 1: Clone this repo
```bash
git clone https://github.com/YOUR_USERNAME/attendance-system.git
cd attendance-system
```

### Step 2: AWS Setup
Follow **`docs/aws-setup.md`** exactly — it covers:
- DynamoDB tables
- Cognito User Pool
- IAM Role
- Lambda functions (paste code from `lambda/` folder)
- API Gateway
- SES email verification
- S3 hosting

### Step 3: Configure your values
Open **`frontend/js/config.js`** and fill in:
```javascript
const CONFIG = {
  USER_POOL_ID: 'us-east-1_XXXXXXXXX',
  CLIENT_ID:    'XXXXXXXXXXXXXXXXXXXXXXXXXX',
  API_BASE:     'https://XXXXX.execute-api.us-east-1.amazonaws.com/prod',
  SES_SENDER:   'your-verified-email@gmail.com',
};
```

### Step 4: Upload frontend to S3
Upload the entire `frontend/` folder contents to your S3 bucket.

## 🛠️ Tech Stack
| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Auth | Amazon Cognito |
| API | Amazon API Gateway (REST) |
| Backend | AWS Lambda (Node.js 22.x) |
| Database | Amazon DynamoDB |
| Email | Amazon SES |
| Hosting | Amazon S3 (static website) |
| PDF | jsPDF (client-side library) |
| QR Generate | qrcodejs |
| QR Scan | html5-qrcode |

## 🔐 Security Features
- Time-limited QR codes (configurable: 5/10/15/30 min)
- One scan per student per lecture (duplicate prevention)
- JWT authentication on every request via Cognito
- Role-based access (student / teacher / admin)

## 📊 DynamoDB Tables
| Table | Partition Key | Sort Key |
|---|---|---|
| Attendance | student_id | lecture_id |
| Lectures | lecture_id | — |
| Users | user_id | — |

## 👨‍💻 Author
Built for Cloud Computing Mini Project — B.E. Computer Engineering
