const usersContainer = document.getElementById('usersContainer');
const searchInput = document.getElementById('search');
const statusFilter = document.getElementById('statusFilter');

// Function to render user
function renderUser(doc) {
  const userDiv = document.createElement('div');
  userDiv.classList.add('user-item');
  userDiv.innerHTML = `
    <div>${doc.data().email}</div>
    <div>${doc.id}</div>
    <div>${doc.data().status}</div>
    <div>${doc.data().lastLogin || 'N/A'}</div>
  `;
  usersContainer.appendChild(userDiv);
}

// Listen for real-time updates
db.collection('users').onSnapshot(snapshot => {
  usersContainer.innerHTML = ''; // clear current list
  snapshot.forEach(doc => {
    renderUser(doc);
  });
});

// Optional: filter by status or search
statusFilter.addEventListener('change', () => {
  const status = statusFilter.value;
  let query = db.collection('users');
  if (status !== 'all') {
    query = query.where('status', '==', status);
  }
  query.get().then(snapshot => {
    usersContainer.innerHTML = '';
    snapshot.forEach(doc => renderUser(doc));
  });
});

searchInput.addEventListener('input', () => {
  const searchText = searchInput.value.toLowerCase();
  db.collection('users').get().then(snapshot => {
    usersContainer.innerHTML = '';
    snapshot.forEach(doc => {
      const email = doc.data().email.toLowerCase();
      if (email.includes(searchText)) {
        renderUser(doc);
      }
    });
  });
});
