// ============================================================
//  auth.js — Cognito Auth + shared API helper
//  Requires config.js to be loaded first
// ============================================================

function getUserPool() {
  return new AmazonCognitoIdentity.CognitoUserPool({
    UserPoolId: CONFIG.USER_POOL_ID,
    ClientId:   CONFIG.CLIENT_ID,
  });
}

// ── Sign Up ───────────────────────────────────────────────────
function cognitoSignUp(name, email, password, role, onSuccess, onError) {
  const attrs = [
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'email',       Value: email }),
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'name',        Value: name  }),
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'custom:role', Value: role  }),
  ];
  getUserPool().signUp(email, password, attrs, null, (err, result) => {
    if (err) return onError(err.message);
    onSuccess(result);
  });
}

// ── Confirm verification code ─────────────────────────────────
function cognitoConfirm(email, code, onSuccess, onError) {
  const user = new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: getUserPool() });
  user.confirmRegistration(code, true, (err) => {
    if (err) return onError(err.message);
    onSuccess();
  });
}

// ── Login ─────────────────────────────────────────────────────
function cognitoLogin(email, password, onSuccess, onError) {
  const authDetails = new AmazonCognitoIdentity.AuthenticationDetails({ Username: email, Password: password });
  const user        = new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: getUserPool() });
  user.authenticateUser(authDetails, {
    onSuccess(result) {
      const payload = result.getIdToken().decodePayload();
      localStorage.setItem('id_token',   result.getIdToken().getJwtToken());
      localStorage.setItem('user_email', email);
      localStorage.setItem('user_name',  payload.name || email.split('@')[0]);
      localStorage.setItem('user_role',  payload['custom:role'] || 'student');
      onSuccess(payload);
    },
    onFailure(err) { onError(err.message); },
  });
}

// ── Logout ────────────────────────────────────────────────────
function cognitoLogout() {
  const user = getUserPool().getCurrentUser();
  if (user) user.signOut();
  localStorage.clear();
  window.location.href = '/index.html';
}

// ── Auth guard ────────────────────────────────────────────────
function requireAuth() {
  if (!localStorage.getItem('id_token')) {
    window.location.href = '/index.html';
    return false;
  }
  return true;
}

// ── API helper — unwraps API Gateway double-wrapped responses ──
async function apiCall(path, method, body) {
  const token = localStorage.getItem('id_token');
  const opts  = {
    method:  method || 'GET',
    headers: { 'Content-Type': 'application/json', 'Authorization': token || '' },
  };
  if (body) opts.body = JSON.stringify(body);

  const res  = await fetch(CONFIG.API_BASE + path, opts);
  const data = await res.json();

  // API Gateway proxy sometimes double-wraps: { statusCode, body: "{...}" }
  if (data.statusCode !== undefined && data.body !== undefined) {
    const inner = typeof data.body === 'string' ? JSON.parse(data.body) : data.body;
    if (data.statusCode >= 400) throw new Error(inner.error || 'Request failed');
    return inner;
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}