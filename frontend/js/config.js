// ============================================================
//  config.js — AWS Configuration
//  Fill in YOUR values from AWS Console
// ============================================================
const CONFIG = {
  USER_POOL_ID: 'us-east-1_SmlI7MxLx',
  CLIENT_ID:    '6ucfa1uv1lup5uoln9vbte5fno',

  // API Gateway prod invoke URL
  API_BASE: 'https://22314i6the.execute-api.us-east-1.amazonaws.com/prod',

  // S3 static website URL (used for QR code link)
  S3_URL: 'http://smart-attendance-ccl.s3-website-us-east-1.amazonaws.com',

  ATTENDANCE_WARNING_THRESHOLD: 75,
};