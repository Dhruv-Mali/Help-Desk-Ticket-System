import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const badgeClass = (value) => String(value || '').toLowerCase().replace(/\s+/g, '-');
const formatDate = (value) => (value ? new Date(value).toLocaleString() : '—');
const isSlaBreached = (t) =>
  t && new Date(t.resolvedAt || Date.now()) > new Date(t.resolutionDue);

function App() {
  const [token, setToken] = useState(sessionStorage.token || '');
  const [user, setUser] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [deps, setDeps] = useState([]);
  const [users, setUsers] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState('Dashboard');
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetUserId, setResetUserId] = useState('');
  const [dark, setDark] = useState(localStorage.dark === 'true');
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState('All');

  const api = async (url, method = 'GET', data) => {
    const r = await fetch('/api' + url, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(data instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      },
      body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data),
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Request failed');
    return j;
  };

  const run = async (fn) => {
    try {
      setError('');
      setBusy(true);
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    const u = await api('/me');
    setUser(u);
    setTickets(await api('/tickets'));
    setDeps(await api('/departments'));
    setPolicies(await api('/policies'));
    if (u.role === 'admin') {
      setUsers(await api('/users'));
      setLogs(await api('/audit'));
    }
  };

  useEffect(() => {
    if (token) run(refresh);
  }, [token]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.dark = dark;
  }, [dark]);

  const submit = (fn) => (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setNotice('');
    run(async () => {
      await fn(data);
      form.reset();
    });
  };

  const logout = () => {
    sessionStorage.removeItem('token');
    setToken('');
    setUser(null);
    setError('');
    setNotice('');
    setAuthMode('login');
  };

  const navTo = (targetPage) => {
    setPage(targetPage);
    setSelected('');
    setError('');
    setNotice('');
    setResetUserId('');
  };

  const t = tickets.find((x) => x._id === selected);
  const admin = user?.role === 'admin';

  const field = (name, placeholder, type = 'text', labelText) => (
    <label>
      {labelText || placeholder}
      <input name={name} placeholder={placeholder} type={type} required />
    </label>
  );

  const deptSelect = () => (
    <label>
      Department
      <select name="department" required>
        <option value="">Select department</option>
        {deps.map((d) => (
          <option key={d._id} value={d._id}>
            {d.name}
          </option>
        ))}
      </select>
    </label>
  );

  const updateTicket = async (id, data) => {
    await api('/tickets/' + id, 'PATCH', data);
    await refresh();
  };

  const deleteTicket = (item) => {
    if (
      !window.confirm(
        `Delete ticket ${item.number} (${item.subject})? This permanently removes the ticket and its attachments.`
      )
    ) {
      return;
    }
    setNotice('');
    run(async () => {
      await api('/tickets/' + item._id, 'DELETE');
      if (selected === item._id) setSelected('');
      await refresh();
      setNotice(`Deleted ticket ${item.number}.`);
    });
  };

  const downloadAttachment = async (f) => {
    const r = await fetch(`/api/tickets/${t._id}/attachments/${f.key}`, {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!r.ok) throw Error('Download failed');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await r.blob());
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const exportCsv = () => {
    const rows = [
      ['ID', 'Subject', 'Priority', 'Status', 'Department', 'Resolution due'],
      ...tickets.map((row) => [
        row.number,
        row.subject,
        row.priority,
        row.status,
        row.department?.name,
        row.resolutionDue,
      ]),
    ];
    const csvText = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v ?? '')
                .replace(/^[=+@\-\t\r\n]/, "'$&")
                .replaceAll('"', '""') +
              '"'
          )
          .join(',')
      )
      .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csvText], { type: 'text/csv' }));
    a.download = 'tickets.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  if (!user) {
    return (
      <div className="auth-page">
        <main className="login">
          <div className="login-head">
            <div className="brand-mark">◈</div>
            <div>
              <h1>IT Helpdesk</h1>
              <p className="muted">
                {authMode === 'login' && 'Sign in to your support workspace'}
                {authMode === 'forgot' && 'Request a password reset token'}
                {authMode === 'reset' && 'Enter your reset token and new password'}
              </p>
            </div>
          </div>

          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}

          {authMode === 'login' && (
            <>
              <form
                onSubmit={submit(async (d) => {
                  const j = await api('/login', 'POST', d);
                  sessionStorage.token = j.token;
                  setToken(j.token);
                })}
              >
                {field('email', 'name@company.com', 'email', 'Email')}
                {field('password', 'Enter your password', 'password', 'Password')}
                <button disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
              </form>
              <div className="toolbar" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="secondary sm"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setAuthMode('forgot');
                  }}
                >
                  Forgot password?
                </button>
                {token && (
                  <button type="button" className="secondary sm" onClick={logout}>
                    Reset session
                  </button>
                )}
              </div>
            </>
          )}

          {authMode === 'forgot' && (
            <>
              <form
                onSubmit={submit(async (d) => {
                  const j = await api('/forgot-password', 'POST', d);
                  setResetEmail(d.email);
                  if (j.mailConfigured) {
                    setAuthMode('reset');
                    setNotice('If an active account matches that email, a reset token has been sent.');
                  } else {
                    setNotice(
                      'SMTP email is not configured on this server. Ask an administrator to reset your password in Users, or configure SMTP in .env.'
                    );
                  }
                })}
              >
                {field('email', 'name@company.com', 'email', 'Account email')}
                <button disabled={busy}>{busy ? 'Sending...' : 'Send reset token'}</button>
              </form>
              <div className="toolbar" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="secondary sm"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setAuthMode('reset');
                  }}
                >
                  Have a token?
                </button>
                <button
                  type="button"
                  className="secondary sm"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setAuthMode('login');
                  }}
                >
                  Back to sign in
                </button>
              </div>
            </>
          )}

          {authMode === 'reset' && (
            <>
              <form
                onSubmit={submit(async (d) => {
                  if (d.newPassword !== d.confirmPassword) throw Error('Passwords do not match');
                  await api('/reset-password', 'POST', {
                    email: d.email,
                    token: d.token,
                    newPassword: d.newPassword,
                  });
                  setAuthMode('login');
                  setNotice('Password reset. Sign in with your new password.');
                })}
              >
                <label>
                  Email
                  <input name="email" placeholder="name@company.com" type="email" defaultValue={resetEmail} required />
                </label>
                {field('token', 'Paste reset token', 'text', 'Reset token')}
                {field('newPassword', 'Minimum 12 characters', 'password', 'New password')}
                {field('confirmPassword', 'Re-enter new password', 'password', 'Confirm new password')}
                <button disabled={busy}>{busy ? 'Resetting...' : 'Reset password'}</button>
              </form>
              <div className="toolbar" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="secondary sm"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setAuthMode('login');
                  }}
                >
                  Back to sign in
                </button>
              </div>
            </>
          )}
        </main>
      </div>
    );
  }

  const filteredTickets = tickets.filter(
    (item) =>
      (status === 'All' || item.status === status) &&
      `${item.number} ${item.subject} ${item.assignee?.name || ''}`
        .toLowerCase()
        .includes(filter.toLowerCase())
  );

  const navItems = [
    'Dashboard',
    'Tickets',
    'New ticket',
    'Reports',
    'Account',
    ...(admin ? ['Users', 'Departments', 'SLA', 'Audit'] : []),
  ];

  const availableTransitions = t
    ? user.role === 'employee'
      ? t.status === 'Resolved'
        ? ['Closed', 'Open']
        : []
      : {
          Open: ['In Progress', 'Resolved'],
          'In Progress': ['Resolved', 'Open'],
          Resolved: ['Closed', 'Open'],
          Closed: ['Open'],
        }[t.status] || []
    : [];

  return (
    <div className="layout">
      <aside>
        <div className="brand">
          <div className="brand-mark">◈</div>
          <span>Helpdesk</span>
        </div>

        <div className="user-card">
          <strong>{user.name}</strong>
          <span>{user.role}</span>
        </div>

        <nav>
          {navItems.map((n) => (
            <button className={page === n ? 'active' : ''} key={n} onClick={() => navTo(n)}>
              <span>{n}</span>
            </button>
          ))}
        </nav>

        <div className="aside-footer">
          <button type="button" onClick={() => setDark(!dark)}>
            {dark ? '☀ Light mode' : '☾ Dark mode'}
          </button>
          <button type="button" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>

      <main>
        <header>
          <div>
            <h1>{page}</h1>
            <p className="muted">
              {page === 'Dashboard' && `${tickets.length} total tickets in your workspace`}
              {page === 'Tickets' && `${filteredTickets.length} of ${tickets.length} tickets shown`}
              {page === 'New ticket' && 'Submit an IT support request'}
              {page === 'Reports' && 'SLA compliance and ticket export'}
              {page === 'Account' && 'Profile details and security'}
              {page === 'Users' && `${users.length} registered accounts`}
              {page === 'Departments' && `${deps.length} active departments`}
              {page === 'SLA' && 'Response and resolution targets in minutes'}
              {page === 'Audit' && `Showing up to ${logs.length} recent ticket and security events`}
            </p>
          </div>
          <div className="actions">
            {['Dashboard', 'Tickets'].includes(page) && (
              <button type="button" onClick={() => navTo('New ticket')}>
                + New ticket
              </button>
            )}
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setNotice('');
                run(refresh);
              }}
            >
              {busy ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </header>

        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}

        {['Dashboard', 'Reports'].includes(page) && (
          <>
            <div className="stats">
              {['All', 'Open', 'In Progress', 'Resolved', 'Closed'].map((s) => (
                <button
                  type="button"
                  key={s}
                  className={`stat-card ${status === s && page === 'Dashboard' ? 'active' : ''}`}
                  onClick={() => {
                    setStatus(s);
                    if (page === 'Reports') navTo('Tickets');
                  }}
                >
                  <small>{s}</small>
                  <h2>{tickets.filter((item) => s === 'All' || item.status === s).length}</h2>
                </button>
              ))}
            </div>

            <article className="toolbar">
              <div>
                <small className="muted">Resolution SLA breaches</small>
                <h2 style={{ marginTop: 4 }}>
                  {tickets.filter((item) => isSlaBreached(item)).length}
                </h2>
              </div>
              <button type="button" className="secondary" onClick={exportCsv}>
                Export CSV
              </button>
            </article>
          </>
        )}

        {['Dashboard', 'Tickets'].includes(page) && (
          <article>
            <div className="toolbar">
              <input
                className="search-input"
                type="search"
                placeholder="Search by ticket ID, subject, or engineer..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {['All', 'Open', 'In Progress', 'Resolved', 'Closed'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="empty">No tickets match the current filter.</div>
            ) : (
              <div className="table">
                <table>
                  <thead>
                    <tr>
                      {['ID', 'Subject', 'Priority', 'Status', 'Engineer', 'SLA due', ...(admin ? [''] : [])].map((h, idx) => (
                        <th key={idx}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTickets.map((item) => {
                      const overdue =
                        !['Resolved', 'Closed'].includes(item.status) && isSlaBreached(item);
                      return (
                        <tr
                          key={item._id}
                          className={`clickable ${selected === item._id ? 'selected' : ''}`}
                          onClick={() => setSelected(item._id)}
                        >
                          <td>
                            <span className="badge muted-badge">{item.number}</span>
                          </td>
                          <td>
                            <strong>{item.subject}</strong>
                          </td>
                          <td>
                            <span className={`badge ${badgeClass(item.priority)}`}>
                              {item.priority}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${badgeClass(item.status)}`}>{item.status}</span>
                          </td>
                          <td>{item.assignee?.name || <span className="muted">Unassigned</span>}</td>
                          <td>
                            {formatDate(item.resolutionDue)}{' '}
                            {overdue && <span className="badge overdue">Overdue</span>}
                          </td>
                          {admin && (
                            <td onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="danger sm"
                                disabled={busy}
                                onClick={() => deleteTicket(item)}
                              >
                                Delete
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        )}

        {t && (
          <article>
            <div className="toolbar">
              <div>
                <div className="actions">
                  <span className="badge muted-badge">{t.number}</span>
                  <span className={`badge ${badgeClass(t.priority)}`}>{t.priority}</span>
                  <span className={`badge ${badgeClass(t.status)}`}>{t.status}</span>
                </div>
                <h2 style={{ marginTop: 8 }}>{t.subject}</h2>
              </div>
              <div className="actions">
                {admin && (
                  <button
                    type="button"
                    className="danger sm"
                    disabled={busy}
                    onClick={() => deleteTicket(t)}
                  >
                    Delete ticket
                  </button>
                )}
                <button type="button" className="secondary sm" onClick={() => setSelected('')}>
                  Close
                </button>
              </div>
            </div>

            <div className="meta-grid">
              <div>
                <small>Department</small>
                <strong>{t.department?.name || '—'}</strong>
              </div>
              <div>
                <small>Category</small>
                <strong>{t.category || 'Other'}</strong>
              </div>
              <div>
                <small>Requester</small>
                <strong>{t.requester?.name || '—'}</strong>
              </div>
              <div>
                <small>Assignee</small>
                <strong>{t.assignee?.name || 'Unassigned'}</strong>
              </div>
              <div>
                <small>First response due</small>
                <strong>{formatDate(t.responseDue)}</strong>
              </div>
              <div>
                <small>Resolution due</small>
                <strong>{formatDate(t.resolutionDue)}</strong>
              </div>
            </div>

            <div className="description-box">{t.description}</div>

            {(availableTransitions.length > 0 || admin) && (
              <div className="toolbar" style={{ marginBottom: 16 }}>
                <div className="actions">
                  {availableTransitions.map((s) => (
                    <button
                      type="button"
                      key={s}
                      className={s === 'Resolved' || s === 'Closed' ? '' : 'secondary'}
                      disabled={busy}
                      onClick={() => run(() => updateTicket(t._id, { status: s }))}
                    >
                      Mark {s}
                    </button>
                  ))}
                </div>
                {admin && (
                  <select
                    style={{ width: 'auto', minWidth: 200 }}
                    value={t.assignee?._id || ''}
                    disabled={busy}
                    onChange={(e) => run(() => updateTicket(t._id, { assignee: e.target.value }))}
                  >
                    <option value="">Unassigned</option>
                    {users
                      .filter((u) => u.role === 'engineer' && u.active)
                      .map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            )}

            <h3>Conversation ({t.comments.length})</h3>
            {t.comments.length === 0 ? (
              <p className="muted" style={{ marginBottom: 12 }}>
                No comments yet.
              </p>
            ) : (
              <div className="comment-list">
                {t.comments.map((c, i) => (
                  <div className="comment-item" key={i}>
                    <div className="comment-head">
                      <strong>{c.author}</strong>
                      <span className="muted">{formatDate(c.date)}</span>
                    </div>
                    <p>{c.body}</p>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={submit(async (d) => {
                await api('/tickets/' + t._id + '/comments', 'POST', d);
                await refresh();
              })}
            >
              <label>
                Add comment
                <input name="body" placeholder="Write a comment..." required />
              </label>
              <div>
                <button disabled={busy}>Send comment</button>
              </div>
            </form>

            <h3 style={{ marginTop: 22 }}>Attachments ({t.attachments.length})</h3>
            {t.attachments.length > 0 && (
              <div className="actions" style={{ marginBottom: 12 }}>
                {t.attachments.map((f) => (
                  <button
                    type="button"
                    className="secondary sm"
                    key={f.key}
                    onClick={() => run(() => downloadAttachment(f))}
                  >
                    ↓ {f.name}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                setNotice('');
                run(async () => {
                  await api('/tickets/' + t._id + '/attachments', 'POST', new FormData(form));
                  form.reset();
                  await refresh();
                });
              }}
            >
              <div className="toolbar">
                <input
                  type="file"
                  name="file"
                  accept="image/png,image/jpeg,application/pdf,text/plain"
                  required
                />
                <button disabled={busy}>Upload file</button>
              </div>
            </form>
          </article>
        )}

        {page === 'New ticket' && (
          <article>
            <h3>Ticket details</h3>
            <form
              onSubmit={submit(async (d) => {
                await api('/tickets', 'POST', d);
                await refresh();
                setPage('Tickets');
                setNotice('Ticket created.');
              })}
            >
              {field('subject', 'Brief summary of the issue', 'text', 'Subject')}
              <label>
                Description
                <textarea name="description" placeholder="Describe steps, error messages, and impact..." required />
              </label>
              <div className="form-grid">
                {deptSelect()}
                <label>
                  Category
                  <select name="category">
                    {['Hardware', 'Software', 'Network', 'Cloud', 'Security', 'Other'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Priority
                  <select name="priority" defaultValue="Medium">
                    {['Low', 'Medium', 'High', 'Critical'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <button disabled={busy}>{busy ? 'Submitting...' : 'Create ticket'}</button>
              </div>
            </form>
          </article>
        )}

        {page === 'Account' && (
          <>
            <article>
              <h3>Profile</h3>
              <div className="meta-grid">
                <div>
                  <small>Name</small>
                  <strong>{user.name}</strong>
                </div>
                <div>
                  <small>Email</small>
                  <strong>{user.email}</strong>
                </div>
                <div>
                  <small>Role</small>
                  <strong style={{ textTransform: 'capitalize' }}>{user.role}</strong>
                </div>
              </div>
            </article>

            <article>
              <h3>Change password</h3>
              <form
                onSubmit={submit(async (d) => {
                  if (d.newPassword !== d.confirmPassword) {
                    throw Error('New passwords do not match');
                  }
                  const j = await api('/change-password', 'POST', {
                    currentPassword: d.currentPassword,
                    newPassword: d.newPassword,
                  });
                  if (j.token) {
                    sessionStorage.token = j.token;
                    setToken(j.token);
                  }
                  setNotice('Password changed successfully.');
                })}
              >
                {field('currentPassword', 'Enter current password', 'password', 'Current password')}
                {field('newPassword', 'Minimum 12 characters', 'password', 'New password')}
                {field('confirmPassword', 'Re-enter new password', 'password', 'Confirm new password')}
                <div>
                  <button disabled={busy}>{busy ? 'Updating...' : 'Update password'}</button>
                </div>
              </form>
            </article>
          </>
        )}

        {admin && page === 'Departments' && (
          <article>
            <h3>Add department</h3>
            <form
              onSubmit={submit(async (d) => {
                await api('/departments', 'POST', d);
                await refresh();
                setNotice('Department added.');
              })}
            >
              <div className="toolbar">
                <input name="name" placeholder="e.g. IT Infrastructure" required />
                <button disabled={busy}>Add department</button>
              </div>
            </form>

            {deps.length === 0 ? (
              <div className="empty">No departments yet. Create one before adding engineers or employees.</div>
            ) : (
              <div className="pill-list">
                {deps.map((d) => (
                  <span className="dept-pill" key={d._id}>
                    {d.name}
                  </span>
                ))}
              </div>
            )}
          </article>
        )}

        {admin && page === 'Users' && (
          <>
            <article>
              <h3>Create user</h3>
              <form
                onSubmit={submit(async (d) => {
                  await api('/users', 'POST', d);
                  await refresh();
                  setNotice('User created.');
                })}
              >
                <div className="form-grid">
                  {field('name', 'Jane Doe', 'text', 'Full name')}
                  {field('email', 'jane@company.com', 'email', 'Email')}
                </div>
                <div className="form-grid">
                  {field('password', 'Minimum 12 characters', 'password', 'Temporary password')}
                  {deptSelect()}
                  <label>
                    Role
                    <select name="role">
                      <option>employee</option>
                      <option>engineer</option>
                      <option>admin</option>
                    </select>
                  </label>
                </div>
                <div>
                  <button disabled={busy}>{busy ? 'Creating...' : 'Create user'}</button>
                </div>
              </form>
            </article>

            <article>
              <h3>All users</h3>
              {users.map((u) => (
                <div className="user-row" key={u._id}>
                  <div className="toolbar">
                    <div>
                      <div className="actions">
                        <strong>{u.name}</strong>
                        <span className="muted">({u.email})</span>
                        <span className="badge muted-badge">{u.role}</span>
                        <span className={`badge ${u.active ? 'active' : 'inactive'}`}>
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="muted" style={{ marginTop: 4 }}>
                        Department: {u.department?.name || '—'}
                      </p>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        className="secondary sm"
                        onClick={() => {
                          setError('');
                          setNotice('');
                          setResetUserId(resetUserId === u._id ? '' : u._id);
                        }}
                      >
                        {resetUserId === u._id ? 'Cancel' : 'Reset password'}
                      </button>
                      <button
                        type="button"
                        className="secondary sm"
                        disabled={u._id === user._id || busy}
                        onClick={() =>
                          run(async () => {
                            setNotice('');
                            await api('/users/' + u._id, 'PATCH', { active: !u.active });
                            await refresh();
                          })
                        }
                      >
                        {u.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        className="danger sm"
                        disabled={u._id === user._id || busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete user ${u.name} (${u.email})? Their assigned tickets will be unassigned.`
                            )
                          ) {
                            run(async () => {
                              setNotice('');
                              await api('/users/' + u._id, 'DELETE');
                              if (resetUserId === u._id) setResetUserId('');
                              await refresh();
                              setNotice(`Deleted user ${u.email}.`);
                            });
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {resetUserId === u._id && (
                    <form
                      style={{ marginTop: 12 }}
                      onSubmit={submit(async (d) => {
                        await api('/users/' + u._id + '/password', 'PATCH', { password: d.password });
                        setResetUserId('');
                        setNotice(`Password reset for ${u.email}.`);
                      })}
                    >
                      <div className="toolbar">
                        <input
                          name="password"
                          placeholder="New password (12+ characters)"
                          type="password"
                          required
                        />
                        <button className="sm" disabled={busy}>
                          Save new password
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </article>
          </>
        )}

        {admin && page === 'SLA' && (
          <div className="sla-grid">
            {policies.map((p) => (
              <article key={p._id}>
                <div className="toolbar" style={{ marginBottom: 12 }}>
                  <h3>{p.priority}</h3>
                  <span className={`badge ${badgeClass(p.priority)}`}>Minutes</span>
                </div>
                <form
                  onSubmit={submit(async (d) => {
                    await api('/policies/' + p.priority, 'PATCH', {
                      response: Number(d.response),
                      resolution: Number(d.resolution),
                    });
                    await refresh();
                    setNotice(`Updated ${p.priority} SLA targets.`);
                  })}
                >
                  <label>
                    First response (min)
                    <input name="response" type="number" min="1" defaultValue={p.response} required />
                  </label>
                  <label>
                    Resolution (min)
                    <input
                      name="resolution"
                      type="number"
                      min="1"
                      defaultValue={p.resolution}
                      required
                    />
                  </label>
                  <button className="sm" disabled={busy}>
                    Save
                  </button>
                </form>
              </article>
            ))}
          </div>
        )}

        {admin && page === 'Audit' && (
          <article>
            {logs.length === 0 ? (
              <div className="empty">No audit events recorded yet.</div>
            ) : (
              <div className="table">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Target / Ticket</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l._id}>
                        <td className="muted">{formatDate(l.createdAt)}</td>
                        <td>{l.actor}</td>
                        <td>
                          <span className="badge muted-badge">{l.action}</span>
                        </td>
                        <td>{l.ticket || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
