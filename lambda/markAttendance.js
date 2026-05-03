// Lambda: markAttendance.js
// POST /mark-attendance
// Marks attendance in DynamoDB + sends email notification via SES

const { DynamoDBClient, GetItemCommand, PutItemCommand, QueryCommand } = require('@aws-sdk/client-dynamodb');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

const dynamo = new DynamoDBClient({ region: 'us-east-1' });
const ses    = new SESClient({ region: 'us-east-1' });

const HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json',
};

// ── SES email notification ────────────────────────────────────
async function sendAttendanceEmail(studentEmail, studentName, subject, teacherName, date, notes) {
  const senderEmail = process.env.SES_SENDER_EMAIL || 'no-reply@yourdomain.com';

  const html = `
    <div style="font-family: -apple-system, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px;">
      <div style="background: #1e293b; color: white; padding: 20px 24px; border-radius: 10px 10px 0 0;">
        <h2 style="margin:0; font-size:18px;">🎓 Attendance Marked</h2>
        <p style="margin:4px 0 0; font-size:13px; opacity:0.8;">Smart Attendance System</p>
      </div>
      <div style="background:#fff; border:1px solid #e5e7eb; border-top:none; padding:24px; border-radius:0 0 10px 10px;">
        <p style="margin:0 0 16px; color:#374151;">Hi <strong>${studentName}</strong>,</p>
        <p style="margin:0 0 16px; color:#374151;">Your attendance has been successfully marked for today's lecture.</p>
        <table style="width:100%; border-collapse:collapse; font-size:14px;">
          <tr style="background:#f9fafb;">
            <td style="padding:10px 14px; color:#6b7280; font-weight:500; border:1px solid #e5e7eb; width:40%">Subject</td>
            <td style="padding:10px 14px; color:#111827; font-weight:600; border:1px solid #e5e7eb;">${subject}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px; color:#6b7280; font-weight:500; border:1px solid #e5e7eb;">Teacher</td>
            <td style="padding:10px 14px; color:#111827; border:1px solid #e5e7eb;">${teacherName}</td>
          </tr>
          <tr style="background:#f9fafb;">
            <td style="padding:10px 14px; color:#6b7280; font-weight:500; border:1px solid #e5e7eb;">Date</td>
            <td style="padding:10px 14px; color:#111827; border:1px solid #e5e7eb;">${date}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px; color:#6b7280; font-weight:500; border:1px solid #e5e7eb;">Time</td>
            <td style="padding:10px 14px; color:#111827; border:1px solid #e5e7eb;">${new Date().toLocaleTimeString('en-IN')}</td>
          </tr>
          ${notes ? `<tr style="background:#f9fafb;"><td style="padding:10px 14px; color:#6b7280; font-weight:500; border:1px solid #e5e7eb;">Lecture Notes</td><td style="padding:10px 14px; color:#111827; border:1px solid #e5e7eb;">${notes}</td></tr>` : ''}
        </table>
        <div style="margin-top:20px; padding:12px 16px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px;">
          <p style="margin:0; color:#166534; font-size:13px;">✅ Status: <strong>Present</strong> — Your attendance has been recorded.</p>
        </div>
        <p style="margin:16px 0 0; font-size:12px; color:#9ca3af;">This is an automated notification from your college attendance system. Do not reply to this email.</p>
      </div>
    </div>`;

  await ses.send(new SendEmailCommand({
    Source: senderEmail,
    Destination: { ToAddresses: [studentEmail] },
    Message: {
      Subject: { Data: `✅ Attendance Marked — ${subject} | ${date}` },
      Body: { Html: { Data: html }, Text: { Data: `Attendance marked for ${subject} on ${date} by ${teacherName}.` } },
    },
  }));
}

// ── Get student's overall attendance % for this subject ───────
async function getStudentSubjectPercentage(studentId, subject) {
  try {
    const result = await dynamo.send(new QueryCommand({
      TableName: 'Attendance',
      KeyConditionExpression: 'student_id = :sid',
      FilterExpression: 'subject = :sub',
      ExpressionAttributeValues: {
        ':sid': { S: studentId },
        ':sub': { S: subject },
      },
    }));
    const records = result.Items || [];
    return records.length; // total present in this subject
  } catch { return 0; }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: HEADERS, body: '' };

  try {
    const { student_id, student_name, student_email, lecture_id } = JSON.parse(event.body);

    if (!student_id || !lecture_id) {
      return { statusCode: 400, headers: HEADERS, body: JSON.stringify({ error: 'student_id and lecture_id required' }) };
    }

    // ── CHECK 1: Lecture exists? ──────────────────────────────
    const lectRes = await dynamo.send(new GetItemCommand({
      TableName: 'Lectures',
      Key: { lecture_id: { S: lecture_id } },
    }));
    if (!lectRes.Item) {
      return { statusCode: 404, headers: HEADERS, body: JSON.stringify({ error: 'Invalid QR code. Lecture not found.' }) };
    }
    const lect = lectRes.Item;

    // ── CHECK 2: QR expired? ──────────────────────────────────
    const now = Math.floor(Date.now() / 1000);
    if (now > parseInt(lect.expires_at.N)) {
      const minAgo = Math.floor((now - parseInt(lect.expires_at.N)) / 60);
      return { statusCode: 410, headers: HEADERS, body: JSON.stringify({ error: `QR expired ${minAgo} min ago. Ask teacher to regenerate.` }) };
    }

    // ── CHECK 3: Already marked? ──────────────────────────────
    const existing = await dynamo.send(new GetItemCommand({
      TableName: 'Attendance',
      Key: { student_id: { S: student_id }, lecture_id: { S: lecture_id } },
    }));
    if (existing.Item) {
      return { statusCode: 409, headers: HEADERS, body: JSON.stringify({ error: 'Attendance already marked for this lecture.' }) };
    }

    // ── SAVE attendance record ────────────────────────────────
    const ts    = Date.now();
    const date  = new Date().toISOString().split('T')[0];
    const subject     = lect.subject.S;
    const teacherName = lect.teacher_name.S;
    const notes       = lect.notes?.S || '';

    await dynamo.send(new PutItemCommand({
      TableName: 'Attendance',
      Item: {
        student_id:    { S: student_id },
        lecture_id:    { S: lecture_id },
        student_name:  { S: student_name || 'Student' },
        student_email: { S: student_email || student_id },
        subject:       { S: subject },
        teacher_id:    { S: lect.teacher_id.S },
        teacher_name:  { S: teacherName },
        marked_at:     { N: String(ts) },
        date:          { S: date },
        status:        { S: 'present' },
      },
    }));

    // ── SEND email notification (non-blocking) ────────────────
    try {
      if (student_email) {
        await sendAttendanceEmail(student_email, student_name, subject, teacherName, date, notes);
      }
    } catch (emailErr) {
      // Don't fail the request if email fails — just log
      console.warn('Email send failed:', emailErr.message);
    }

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        success: true,
        message: `Attendance marked for ${subject}!`,
        subject, teacher: teacherName, date,
        email_sent: !!student_email,
      }),
    };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: err.message }) };
  }
};
