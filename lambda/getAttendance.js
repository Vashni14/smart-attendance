const { DynamoDBClient, QueryCommand } = require('@aws-sdk/client-dynamodb');
const client = new DynamoDBClient({ region: 'us-east-1' });

const HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Content-Type': 'application/json',
};

function toPlain(item) {
  return {
    student_id:    item.student_id?.S,
    student_name:  item.student_name?.S,
    student_email: item.student_email?.S,
    lecture_id:    item.lecture_id?.S,
    subject:       item.subject?.S,
    teacher_name:  item.teacher_name?.S,
    date:          item.date?.S,
    marked_at:     item.marked_at?.N
      ? new Date(parseInt(item.marked_at.N)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
      : null,
    status: item.status?.S,
  };
}

exports.handler = async (event) => {
  console.log('EVENT:', JSON.stringify(event));

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: HEADERS, body: '' };
  }

  const params     = event.queryStringParameters || {};
  const student_id = params.student_id || null;
  const lecture_id = params.lecture_id || null;

  console.log('student_id:', student_id, '| lecture_id:', lecture_id);

  try {
    let items = [];

    if (student_id) {
      const res = await client.send(new QueryCommand({
        TableName: 'Attendance',
        KeyConditionExpression: 'student_id = :sid',
        ExpressionAttributeValues: { ':sid': { S: student_id } },
        ScanIndexForward: false,
      }));
      items = res.Items || [];

    } else if (lecture_id) {
      const res = await client.send(new QueryCommand({
        TableName: 'Attendance',
        IndexName: 'lecture_id-index',
        KeyConditionExpression: 'lecture_id = :lid',
        ExpressionAttributeValues: { ':lid': { S: lecture_id } },
      }));
      items = res.Items || [];
    }

    const records = items.map(toPlain);
    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({ success: true, count: records.length, records }),
    };

  } catch (err) {
    console.error('ERROR:', err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: err.message }) };
  }
};
