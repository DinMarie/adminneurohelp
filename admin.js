// admin.js (type=module)
import { auth, db } from './firebase.js'; // make sure firebase.js exists and exports `auth` and `db`
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

/*
  CONFIG SECTION
  Change collection names here if your Firestore uses different names.
*/
const COLLECTIONS = {
  users: 'users',            // users collection name
  journals: 'journals',      // journal entries collection name
  moods: 'mood_reports',     // mood reports collection name
  feedback: 'feedback'       // feedback/reports collection name
};

/* UI elements */
const totalUsersEl = document.getElementById('totalUsers');
const activeUsersEl = document.getElementById('activeUsers');
const totalJournalsEl = document.getElementById('totalJournals');
const reportsListEl = document.getElementById('reportsList');
const pendingListEl = document.getElementById('pendingList');
const moodNoteEl = document.getElementById('moodNote');
const adminEmailEl = document.getElementById('adminEmail');
const othersBtn = document.getElementById('othersBtn');
const othersMenu = document.getElementById('othersMenu');

othersBtn.addEventListener('click', () => {
  othersMenu.classList.toggle('hidden');
});

/* SIGN OUT */
document.getElementById('signOutBtn').addEventListener('click', async () => {
  await signOut(auth);
  window.location.href = 'index.html';
});

/* HELPER: safe collection read (returns snapshot or null) */
async function safeGetCollection(name, q=null) {
  try {
    if (q) return await getDocs(q);
    return await getDocs(collection(db, name));
  } catch (err) {
    console.error('Firestore read error:', err);
    return null;
  }
}

/* compute active users (within last 7 days) */
function isActive(timestamp) {
  if (!timestamp) return false;
  // Timestamp can be Firestore Timestamp or ISO string
  let time;
  if (timestamp.seconds !== undefined && timestamp.nanoseconds !== undefined) {
    time = timestamp.toDate();
  } else if (typeof timestamp === 'object' && timestamp.toDate) {
    time = timestamp.toDate();
  } else {
    time = new Date(timestamp);
  }
  const sevenDays = 1000 * 60 * 60 * 24 * 7;
  return (Date.now() - time.getTime()) <= sevenDays;
}

/* RENDER FUNCTIONS */
async function loadTotals() {
  // Total users
  const usersSnap = await safeGetCollection(COLLECTIONS.users);
  const totalUsers = usersSnap ? usersSnap.size : '—';
  totalUsersEl.textContent = totalUsers;

  // Active users (try to compute if lastLogin or lastActive exists)
  let activeCount = 0;
  if (usersSnap) {
    usersSnap.forEach(doc => {
      const data = doc.data();
      const possible = data.lastLogin || data.last_active || data.lastSignedInTime || data.last_seen || data.updatedAt;
      if (isActive(possible)) activeCount++;
    });
  } else {
    activeCount = '—';
  }
  activeUsersEl.textContent = activeCount;

  // Total journals
  const journalsSnap = await safeGetCollection(COLLECTIONS.journals);
  totalJournalsEl.textContent = journalsSnap ? journalsSnap.size : '—';
}

async function loadReportsAndPending() {
  // Reports list (feedback)
  const feedSnap = await safeGetCollection(COLLECTIONS.feedback);
  reportsListEl.innerHTML = '';
  if (feedSnap && feedSnap.size > 0) {
    feedSnap.forEach(doc => {
      const d = doc.data();
      const title = d.title || d.subject || d.type || 'Report';
      const email = d.email || d.userEmail || d.user || 'unknown';
      const created = d.createdAt ? (d.createdAt.toDate ? d.createdAt.toDate().toLocaleString() : new Date(d.createdAt).toLocaleString()) : '';
      const li = document.createElement('li');
      li.textContent = `${title} — ${email} ${created ? '• '+created : ''}`;
      reportsListEl.appendChild(li);
    });
  } else {
    reportsListEl.innerHTML = '<li>No reports</li>';
  }

  // Pending AI from journals (look for aiStatus == 'pending' if field exists)
  const pending = [];
  if (COLLECTIONS.journals) {
    // try query where aiStatus == 'pending' (needs index in large DB)
    try {
      const q = query(collection(db, COLLECTIONS.journals), where('aiStatus', '==', 'pending'), orderBy('createdAt', 'desc'), limit(10));
      const snap = await safeGetCollection(null, q);
      if (snap && snap.size>0) {
        snap.forEach(doc => pending.push({id: doc.id, ...doc.data()}));
      }
    } catch (err) {
      // fallback: scan all small collections
      const all = await safeGetCollection(COLLECTIONS.journals);
      if (all) {
        all.forEach(doc => {
          const d = doc.data();
          if (d.aiStatus === 'pending' || d.ai_status === 'pending') pending.push({id: doc.id, ...d});
        });
      }
    }
  }

  pendingListEl.innerHTML = '';
  if (pending.length) {
    pending.forEach(p => {
      const li=document.createElement('li');
      li.textContent = `${p.userId || p.user || p.email || 'user'} • ${p.createdAt ? (p.createdAt.toDate ? p.createdAt.toDate().toLocaleString() : new Date(p.createdAt).toLocaleString()) : ''}`;
      pendingListEl.appendChild(li);
    });
  } else {
    pendingListEl.innerHTML = '<li>No pending AI tasks</li>';
  }
}

/* MOOD TRENDS: compute average moodValue per day for last 14 days */
async function loadMoodTrends() {
  const moodSnap = await safeGetCollection(COLLECTIONS.moods);
  if (!moodSnap) {
    moodNoteEl.textContent = 'No data';
    return;
  }

  // gather last 30 days numeric moodValue
  const now = new Date();
  const cutoff = new Date(now.getTime() - 1000*60*60*24*30);
  const daily = {}; // yyyy-mm-dd -> {sum, n}
  moodSnap.forEach(doc => {
    const d = doc.data();
    let val = d.moodValue ?? d.mood ?? d.value ?? null;
    const ts = d.createdAt || d.timestamp || d.date || null;
    let dateObj = null;
    if (ts) {
      if (ts.toDate) dateObj = ts.toDate();
      else dateObj = new Date(ts);
    } else if (d.created_at) {
      dateObj = new Date(d.created_at);
    }
    if (!dateObj) return;
    if (dateObj < cutoff) return;
    if (val === null || val === undefined) return;
    val = Number(val);
    if (isNaN(val)) return;
    const key = dateObj.toISOString().slice(0,10);
    if (!daily[key]) daily[key] = {sum:0,n:0};
    daily[key].sum += val;
    daily[key].n += 1;
  });

  // prepare arrays sorted by date
  const days = Object.keys(daily).sort();
  if (days.length === 0) {
    moodNoteEl.textContent = 'No recent mood data';
    // clear canvas if any
    drawMoodChart([],[]);
    return;
  }
  const labels = days;
  const values = days.map(k => Math.round((daily[k].sum/daily[k].n)*10)/10);

  moodNoteEl.textContent = `Showing ${labels.length} days of mood averages`;
  drawMoodChart(labels, values);
}

/* small chart drawing using canvas (no external libs) */
function drawMoodChart(labels, values) {
  const canvas = document.getElementById('moodChart');
  const ctx = canvas.getContext('2d');
  // clear
  ctx.clearRect(0,0,canvas.width,canvas.height);

  if (!values || values.length===0) {
    ctx.fillStyle = '#999';
    ctx.font = '14px sans-serif';
    ctx.fillText('No mood data', 20, 40);
    return;
  }

  // draw simple line chart
  const padding = 30;
  const w = canvas.width - padding*2;
  const h = canvas.height - padding*2;
  const max = Math.max(...values);
  const min = Math.min(...values);
  // draw axes
  ctx.strokeStyle = '#ddd';
  ctx.beginPath();
  ctx.moveTo(padding, padding);
  ctx.lineTo(padding, padding+h);
  ctx.lineTo(padding+w, padding+h);
  ctx.stroke();

  // draw line
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = padding + (w * (i/(values.length-1 || 1)));
    const y = padding + h - ((v - min) / ((max-min) || 1) * h);
    if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.strokeStyle = '#9b59ff';
  ctx.lineWidth = 2;
  ctx.stroke();

  // draw points
  ctx.fillStyle = '#6b46c1';
  values.forEach((v,i)=>{
    const x = padding + (w * (i/(values.length-1 || 1)));
    const y = padding + h - ((v - min) / ((max-min) || 1) * h);
    ctx.beginPath(); ctx.arc(x,y,3,0,Math.PI*2); ctx.fill();
  });
}

/* ON AUTH: check admin rights (looks for admins collection entry with email) */
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    // not signed in — go to login
    window.location.href = 'index.html';
    return;
  }

  adminEmailEl.textContent = user.email || 'admin';

  // admin check: check collection 'admins' for document with email == user.email
  try {
    const adminsRef = collection(db, 'admins');
    const q = query(adminsRef, where('email', '==', user.email));
    const snap = await safeGetCollection(null, q);
    if (!snap || snap.empty) {
      alert('You are authenticated but not an admin. Contact the system owner.');
      await signOut(auth);
      window.location.href = 'index.html';
      return;
    }
  } catch (err) {
    console.error('Admin check error', err);
    alert('Admin check failed. Check console.');
    await signOut(auth);
    window.location.href = 'index.html';
    return;
  }

  // load dashboard data (best-effort, non-blocking)
  loadTotals();
  loadReportsAndPending();
  loadMoodTrends();
});
