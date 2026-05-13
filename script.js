const SUPABASE_URL = 'https://prbiejisqhygbpxtxnxn.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InByYmllamlzcWh5Z2JweHR4bnhuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2MjY5NzksImV4cCI6MjA5NDIwMjk3OX0.6wRgNH1LnXGe09pDuNYTBh4jif2iM1Qjb_c46Fkhw88';

const supa = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Inicializar Stripe
const stripe = Stripe('pk_test_51TWTq6QsXNJG0uaOGv8ek17ANR7ocEYQ1LfCF43ReRKOzLWgDjT3mh9oAOcppghIem9E0NWqMlseQ0Ok17jumtc5000mm0Ydx8');

// Elementos DOM
const authBtn = document.getElementById('auth-btn');
const authModal = document.getElementById('auth-modal');
const closeModal = document.querySelector('.close-modal');
const btnLogin = document.getElementById('btn-login');
const btnSignup = document.getElementById('btn-signup');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authMsg = document.getElementById('auth-msg');
const userWelcome = document.getElementById('user-welcome');
const premiumBtn = document.getElementById('premium-btn');

let currentUser = null;

// --- LÓGICA DE PAGOS (STRIPE) ---

premiumBtn.onclick = async () => {
    if (!currentUser) {
        showAuthMsg("Por favor, inicia sesión para acceder a FitCalc Pro", "error");
        authModal.classList.remove('hidden');
        return;
    }

    try {
        const { error } = await stripe.redirectToCheckout({
            lineItems: [{
                price: 'price_1TWTsOQsXNJG0uaO4k8xet22', 
                quantity: 1,
            }],
            mode: 'subscription',
            successUrl: window.location.href,
            cancelUrl: window.location.href,
            customerEmail: currentUser.email
        });

        if (error) {
            console.error("Error de Stripe:", error);
            alert("Error al conectar con el pago: " + error.message);
        }
    } catch (err) {
        console.error("Error inesperado:", err);
        alert("Aviso de Stripe: " + err.message);
    }
};

// --- LÓGICA DE AUTENTICACIÓN ---

// Abrir/Cerrar Modal
authBtn.onclick = () => authModal.classList.remove('hidden');
closeModal.onclick = () => authModal.classList.add('hidden');

window.onclick = (event) => {
    if (event.target == authModal) authModal.classList.add('hidden');
}

// Registro
btnSignup.onclick = async () => {
    const email = authEmail.value;
    const password = authPassword.value;

    if (!email || !password) {
        showAuthMsg("Por favor, ingresa email y contraseña", "error");
        return;
    }

    const { data, error } = await supa.auth.signUp({ email, password });

    if (error) {
        showAuthMsg(error.message, "error");
    } else {
        showAuthMsg("Cuenta creada. Revisa tu email para confirmar.", "success");
    }
}

// Login
btnLogin.onclick = async () => {
    const email = authEmail.value;
    const password = authPassword.value;

    if (!email || !password) {
        showAuthMsg("Por favor, ingresa email y contraseña", "error");
        return;
    }

    const { data, error } = await supa.auth.signInWithPassword({ email, password });

    if (error) {
        showAuthMsg(error.message, "error");
    } else {
        currentUser = data.user;
        showAuthMsg("¡Bienvenido de vuelta!", "success");
        updateUIForUser();
        setTimeout(() => authModal.classList.add('hidden'), 1500);
    }
}

function showAuthMsg(text, type) {
    authMsg.innerText = text;
    authMsg.className = `auth-message ${type}`;
}

async function updateUIForUser() {
    if (currentUser) {
        authBtn.innerText = "Cerrar Sesión";
        userWelcome.innerText = `Hola, ${currentUser.email.split('@')[0]}! Tus Datos`;
        authBtn.onclick = async () => {
            await supa.auth.signOut();
            currentUser = null;
            authBtn.innerText = "Entrar / Registrarse";
            userWelcome.innerText = "Datos Biométricos";
            authBtn.onclick = () => authModal.classList.remove('hidden');
        };
    }
}

// Verificar sesión al cargar la página
window.onload = async () => {
    const { data: { session } } = await supa.auth.getSession();
    if (session) {
        currentUser = session.user;
        updateUIForUser();
    }
}

// --- LÓGICA DE CÁLCULO ---

document.getElementById('calculate-btn').addEventListener('click', calculateMetrics);

async function calculateMetrics() {
    const gender = document.getElementById('gender').value;
    const age = parseInt(document.getElementById('age').value);
    const weight = parseFloat(document.getElementById('weight').value);
    const height = parseFloat(document.getElementById('height').value);
    const activity = parseFloat(document.getElementById('activity').value);
    const goal = document.getElementById('goal').value;

    if (!age || !weight || !height) {
        alert("Por favor, completa todos los campos biométricos.");
        return;
    }

    // Fórmula Mifflin-St Jeor
    let tmb = (gender === 'male')
        ? (10 * weight) + (6.25 * height) - (5 * age) + 5
        : (10 * weight) + (6.25 * height) - (5 * age) - 161;

    let tdee = tmb * activity;
    let targetCalories = (goal === 'lose') ? tdee - 500 : (goal === 'gain') ? tdee + 300 : tdee;

    const proteinGrams = weight * 2;
    const proteinCals = proteinGrams * 4;
    const fatsCals = targetCalories * 0.25;
    const fatsGrams = fatsCals / 9;
    const carbsCals = targetCalories - proteinCals - fatsCals;
    const carbsGrams = carbsCals / 4;

    const workoutPlan = generateWorkoutPlan(goal);
    displayResults(targetCalories, proteinGrams, proteinCals, carbsGrams, carbsCals, fatsGrams, fatsCals, workoutPlan);

    // GUARDAR EN BASE DE DATOS SI HAY USUARIO
    if (currentUser) {
        const { error } = await supa
            .from('profiles')
            .upsert({
                id: currentUser.id,
                email: currentUser.email,
                gender,
                age,
                weight,
                height,
                activity_level: activity.toString(),
                goal,
                workout_plan: workoutPlan,
                updated_at: new Date()
            });

        if (error) console.error("Error guardando perfil:", error.message);
        else console.log("Datos sincronizados en la nube ☁️");
    }
}

function displayResults(cals, pG, pC, cG, cC, fG, fC, workoutPlan) {
    const resSection = document.getElementById('results-section');
    resSection.classList.remove('hidden');

    document.getElementById('res-calories').innerText = Math.round(cals);
    document.getElementById('res-protein').innerText = `${Math.round(pG)}g`;
    document.querySelector('.protein .macro-cal').innerText = `${Math.round(pC)} kcal`;
    document.getElementById('res-carbs').innerText = `${Math.round(cG)}g`;
    document.querySelector('.carbs .macro-cal').innerText = `${Math.round(cC)} kcal`;
    document.getElementById('res-fats').innerText = `${Math.round(fG)}g`;
    document.querySelector('.fats .macro-cal').innerText = `${Math.round(fC)} kcal`;

    const workoutContainer = document.getElementById('workout-plan-container');
    workoutContainer.innerHTML = '';
    
    workoutPlan.forEach(day => {
        const card = document.createElement('div');
        card.className = 'workout-day-card';
        card.innerHTML = `<h4>${day.day}: ${day.title}</h4><p>${day.details}</p>`;
        workoutContainer.appendChild(card);
    });

    // LÓGICA DE BLOQUEO PRO
    const isPro = currentUser && currentUser.user_metadata && currentUser.user_metadata.is_pro === true;
    const overlay = document.getElementById('premium-overlay');
    
    if (!isPro) {
        workoutContainer.classList.add('content-blurred');
        overlay.classList.remove('hidden');
    } else {
        workoutContainer.classList.remove('content-blurred');
        overlay.classList.add('hidden');
    }

    resSection.scrollIntoView({ behavior: 'smooth' });
}

function generateWorkoutPlan(goal) {
    if (goal === 'gain') {
        return [
            { day: "Día 1", title: "Empuje (Pecho, Hombros, Tríceps)", details: "4 series x 8-12 reps. Priorizar Press de Banca y Press Militar." },
            { day: "Día 2", title: "Tirón (Espalda, Bíceps)", details: "4 series x 8-12 reps. Priorizar Dominadas y Remos." },
            { day: "Día 3", title: "Piernas (Cuádriceps, Femorales, Gemelos)", details: "4 series x 8-12 reps. Sentadillas y Prensa." },
            { day: "Día 4", title: "Descanso Activo", details: "Caminata ligera o movilidad (20-30 min)." },
            { day: "Día 5", title: "Empuje/Tirón (Upper)", details: "3 series x 10-15 reps." },
            { day: "Día 6", title: "Piernas (Lower)", details: "3 series x 10-15 reps." },
            { day: "Día 7", title: "Descanso Total", details: "Recuperación muscular." }
        ];
    } else if (goal === 'lose') {
        return [
            { day: "Día 1", title: "Full Body Fuerza", details: "3 series x 8-10 reps. Ejercicios compuestos pesados." },
            { day: "Día 2", title: "Cardio HIIT + Core", details: "20 min intervalos alta intensidad + 10 min abdomen." },
            { day: "Día 3", title: "Full Body Fuerza", details: "3 series x 8-10 reps. Variación de ejercicios compuestos." },
            { day: "Día 4", title: "Descanso Activo", details: "Caminata 45 min o Yoga." },
            { day: "Día 5", title: "Full Body Fuerza", details: "3 series x 8-10 reps." },
            { day: "Día 6", title: "Cardio LISS", details: "45-60 min caminata rápida o bicicleta estática." },
            { day: "Día 7", title: "Descanso Total", details: "Recuperación general." }
        ];
    } else {
        return [
            { day: "Día 1", title: "Fuerza General (Upper)", details: "3 series x 10-12 reps. Enfoque en técnica." },
            { day: "Día 2", title: "Fuerza General (Lower)", details: "3 series x 10-12 reps. Enfoque en técnica." },
            { day: "Día 3", title: "Deporte o Cardio Moderado", details: "30-45 min de actividad cardiovascular." },
            { day: "Día 4", title: "Descanso", details: "Actividad ligera." },
            { day: "Día 5", title: "Full Body Ligero", details: "3 series x 12-15 reps." },
            { day: "Día 6", title: "Movilidad y Core", details: "Yoga, Pilates o estiramientos profundos." },
            { day: "Día 7", title: "Descanso Total", details: "Recuperación general." }
        ];
    }
}
