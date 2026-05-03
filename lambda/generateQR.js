// Lambda: generateQR.js
// POST /generate-qr
// Teacher calls this to create a time-limited lecture QR code

const { DynamoDBClient, PutItemCommand } = require('@aws-sdk/client-dynamodb');
const client = new DynamoDBClient({ region: 'us-east-1' });

const HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json',
};

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: HEADERS, body: '' };

  try {
    const { subject, teacher_id, teacher_name, valid_minutes = 10, notes = '' } = JSON.parse(event.body);

    if (!subject || !teacher_id) {
      return { statusCode: 400, headers: HEADERS, body: JSON.stringify({ error: 'subject and teacher_id are required' }) };
    }

    const timestamp  = Date.now();
    const lecture_id = `${subject.replace(/\s+/g, '_')}-${timestamp}`;
    const expires_at = Math.floor(timestamp / 1000) + valid_minutes * 60;

    // S3 website URL — update this after S3 setup
    const S3_URL = process.env.S3_WEBSITE_URL || 'http://your-bucket.s3-website-us-east-1.amazonaws.com';
    const qr_url = `${S3_URL}/pages/student.html?lecture_id=${lecture_id}`;

    await client.send(new PutItemCommand({
      TableName: 'Lectures',
      Item: {
        lecture_id:    { S: lecture_id },
        subject:       { S: subject },
        teacher_id:    { S: teacher_id },
        teacher_name:  { S: teacher_name || 'Teacher' },
        notes:         { S: notes },
        created_at:    { N: String(timestamp) },
        expires_at:    { N: String(expires_at) },
        valid_minutes: { N: String(valid_minutes) },
        date:          { S: new Date().toISOString().split('T')[0] },
      },
    }));

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({ success: true, lecture_id, qr_url, expires_at, valid_minutes }),
    };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: err.message }) };
  }
};
