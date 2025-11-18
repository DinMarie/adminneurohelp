// firebase.js (type="module")
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDxi41yKyoS0Apwqn4NNGH51vL5CU_F4AU",
  authDomain: "neurohelp-95e92.firebaseapp.com",
  projectId: "neurohelp-95e92",
  storageBucket: "neurohelp-95e92.firebasestorage.app",
  messagingSenderId: "1082023733271",
  appId: "1:1082023733271:web:2a49305375051ee917d452"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
