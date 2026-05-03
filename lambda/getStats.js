const { DynamoDBClient, QueryCommand, ScanCommand } = require('@aws-sdk/client-dynamodb');
const client = new DynamoDBClient({ region: 'us-east-1' });

const HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Content-Type': 'application/json',
};

const THRESHOLD = 75;

exports.handler = async (event) => {
  console.log('EVENT:', JSON.stringify(event));

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: HEADERS, body: '' };
  }

  // Safely get query parameters — handle all possible formats
  const params = event.queryStringParameters || 
                 event.QueryStringParameters || 
                 event.query || 
                 {};

  const student_id = params.student_id || null;
  const teacher_id = params.teacher_id || null;

  console.log('student_id:', student_id, '| teacher_id:', teacher_id);

  if (!student_id && !teacher_id) {
    return {
      statusCode: 400,
      headers: HEADERS,
      body: JSON.stringify({ error: 'Provide student_id or teacher_id', received_params: params, full_event_keys: Object.keys(event) }),
    };
  }

  try {
    if (student_id) {
      // Get student's attendance records
      const attendRes = await client.send(new QueryCommand({
        TableName: 'Attendance',
        KeyConditionExpression: 'student_id = :sid',
        ExpressionAttributeValues: { ':sid': { S: student_id } },
      }));
      const attended = attendRes.Items || [];

      // Get all lectures to calculate total classes per subject
      const lectRes = await client.send(new ScanCommand({ TableName: 'Lectures' }));
      const allLectures = lectRes.Items || [];

      // Group lectures by subject
      const subjectLectures = {};
      allLectures.forEach(l => {
        const sub = l.subject?.S;
        if (sub) subjectLectures[sub] = (subjectLectures[sub] || 0) + 1;
      });

      // Group attended by subject
      const subjectAttended = {};
      attended.forEach(r => {
        const sub = r.subject?.S;
        if (sub) subjectAttended[sub] = (subjectAttended[sub] || 0) + 1;
      });

      // Build subject breakdown
      const subjects = Object.keys(subjectLectures).map(sub => {
        const total   = subjectLectures[sub];
        const present = subjectAttended[sub] || 0;
        const pct     = total > 0 ? Math.round((present / total) * 100) : 0;
        return { subject: sub, total, present, absent: total - present, percentage: pct, is_low: pct < THRESHOLD };
      });

      const totalClasses = Object.values(subjectLectures).reduce((a, b) => a + b, 0);
      const totalPresent = attended.length;
      const overallPct   = totalClasses > 0 ? Math.round((totalPresent / totalClasses) * 100) : 0;

      return {
        statusCode: 200,
        headers: HEADERS,
        body: JSON.stringify({
          success: true,
          total_classes: totalClasses,
          total_present: totalPresent,
          total_absent: totalClasses - totalPresent,
          overall_percentage: overallPct,
          low_attendance_count: subjects.filter(s => s.is_low).length,
          subjects: subjects.sort((a, b) => a.percentage - b.percentage),
        }),
      };
    }

    if (teacher_id) {
      const lectRes = await client.send(new ScanCommand({
        TableName: 'Lectures',
        FilterExpression: 'teacher_id = :tid',
        ExpressionAttributeValues: { ':tid': { S: teacher_id } },
      }));
      const attendRes = await client.send(new ScanCommand({
        TableName: 'Attendance',
        FilterExpression: 'teacher_id = :tid',
        ExpressionAttributeValues: { ':tid': { S: teacher_id } },
      }));

      return {
        statusCode: 200,
        headers: HEADERS,
        body: JSON.stringify({
          success: true,
          total_lectures: lectRes.Items?.length || 0,
          total_present: attendRes.Items?.length || 0,
          low_attendance_count: 0,
        }),
      };
    }

  } catch (err) {
    console.error('ERROR:', err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: err.message }) };
  }
};
