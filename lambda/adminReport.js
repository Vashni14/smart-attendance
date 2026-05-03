// Lambda: adminReport.js
// GET /admin-report
// HOD/Admin calls this to get college-wide attendance summary

const { DynamoDBClient, ScanCommand } = require('@aws-sdk/client-dynamodb');
const client = new DynamoDBClient({ region: 'us-east-1' });

const HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Content-Type': 'application/json',
};

const WARNING_THRESHOLD = parseInt(process.env.ATTENDANCE_THRESHOLD || '75');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: HEADERS, body: '' };

  try {
    // 1. Scan all attendance records
    const attendRes = await client.send(new ScanCommand({ TableName: 'Attendance' }));
    const allAttendance = attendRes.Items || [];

    // 2. Scan all lectures
    const lectRes = await client.send(new ScanCommand({ TableName: 'Lectures' }));
    const allLectures = lectRes.Items || [];

    // 3. Build: total lectures per subject
    const subjectTotalMap = {};   // subject → total lectures
    const subjectTeacherMap = {}; // subject → teacher name
    allLectures.forEach(l => {
      const sub = l.subject?.S;
      const teacher = l.teacher_name?.S;
      if (sub) {
        subjectTotalMap[sub] = (subjectTotalMap[sub] || 0) + 1;
        if (teacher) subjectTeacherMap[sub] = teacher;
      }
    });

    // 4. Build: per (student + subject) present count
    // Key: student_id__subject
    const matrix = {}; // { student_id__subject → { student_name, email, subject, teacher, present } }
    allAttendance.forEach(r => {
      const sid     = r.student_id?.S;
      const subject = r.subject?.S;
      if (!sid || !subject) return;
      const key = `${sid}__${subject}`;
      if (!matrix[key]) {
        matrix[key] = {
          student_id:    sid,
          student_name:  r.student_name?.S || sid,
          student_email: r.student_email?.S || sid,
          subject,
          teacher_name:  r.teacher_name?.S || '',
          present:       0,
        };
      }
      matrix[key].present++;
    });

    // 5. Compute percentage for each student-subject pair
    const records = Object.values(matrix).map(entry => {
      const total      = subjectTotalMap[entry.subject] || entry.present;
      const percentage = total > 0 ? Math.round((entry.present / total) * 100) : 0;
      return { ...entry, total, percentage };
    });

    // 6. College-wide stats
    const total_lectures = allLectures.length;
    const total_records  = allAttendance.length;
    const avg_attendance = records.length > 0
      ? Math.round(records.reduce((a, r) => a + r.percentage, 0) / records.length)
      : 0;
    const low_count = records.filter(r => r.percentage < WARNING_THRESHOLD).length;

    // Sort: most at-risk first
    records.sort((a, b) => a.percentage - b.percentage);

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        success:         true,
        total_lectures,
        total_records,
        avg_attendance,
        low_count,
        warning_threshold: WARNING_THRESHOLD,
        records,
      }),
    };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: err.message }) };
  }
};
