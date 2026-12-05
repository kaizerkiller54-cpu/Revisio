import React, { useState, useEffect } from "react";
import {
  RevisioSpace,
  getRememberedSpace,
  setRememberedSpace,
  saveSpaceSession,
} from "./spaceStorage";
import {
  LogIn,
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  MessageSquare,
  ArrowRight,
  ArrowLeft,
  KeyRound,
  CheckCircle2,
  Check,
  X,
  ShieldCheck,
  Calendar,
  GraduationCap,
  UserPlus,
  User as UserIcon,
} from "lucide-react";
import { motion } from "motion/react";

import heroEtudiants from "./assets/images/hero_etudiants.webp";
import heroCampus from "./assets/images/hero_campus.webp";
import heroTp from "./assets/images/hero_tp.webp";

/**
 * Modular registration field definitions per space.
 * Easy to extend if specific fields are added for Inge1 EN or Inge1 FR in the future.
 */
export interface RegistrationFieldConfig {
  id: "nom" | "prenom" | "email" | "telephone" | "motDePasse" | "confirmMotDePasse";
  label: string;
  placeholder: string;
  helpText?: string;
  required: boolean;
}

export const REGISTRATION_FIELDS_BY_SPACE: Record<
  RevisioSpace,
  RegistrationFieldConfig[]
> = {
  fr: [
    {
      id: "nom",
      label: "Nom",
      placeholder: "TALLA",
      required: true,
    },
    {
      id: "prenom",
      label: "Prénom",
      placeholder: "Roland",
      required: true,
    },
    {
      id: "email",
      label: "Adresse E-mail académique",
      placeholder: "votre.email@isj.cm",
      required: true,
    },
    {
      id: "telephone",
      label: "Numéro de téléphone (optionnel)",
      placeholder: "655123456",
      helpText: "Composez vos 9 chiffres après +237 (ex : 655123456).",
      required: false,
    },
    {
      id: "motDePasse",
      label: "Mot de passe",
      placeholder: "8 caractères min, lettres et chiffres",
      required: true,
    },
    {
      id: "confirmMotDePasse",
      label: "Confirmer le mot de passe",
      placeholder: "Retapez votre mot de passe",
      required: true,
    },
  ],
  en: [
    {
      id: "nom",
      label: "Last Name",
      placeholder: "SMITH",
      required: true,
    },
    {
      id: "prenom",
      label: "First Name",
      placeholder: "Alice",
      required: true,
    },
    {
      id: "email",
      label: "Academic Email Address",
      placeholder: "your.email@isj.cm",
      required: true,
    },
    {
      id: "telephone",
      label: "Mobile Phone Number (optional)",
      placeholder: "655123456",
      helpText: "Enter your 9 digits after +237 (e.g. 655123456).",
      required: false,
    },
    {
      id: "motDePasse",
      label: "Password",
      placeholder: "At least 8 characters, letters & numbers",
      required: true,
    },
    {
      id: "confirmMotDePasse",
      label: "Confirm Password",
      placeholder: "Re-enter your password",
      required: true,
    },
  ],
};

interface CarouselSlide {
  image: string;
  kicker: string;
  titleStart: string;
  titleHighlight: string;
  subtitle: string;
}

const LOGIN_CAROUSEL_BY_SPACE: Record<RevisioSpace, CarouselSlide[]> = {
  fr: [
    {
      image: heroEtudiants,
      kicker: "Promotion 2026 • Niveau 1 (Inge1 FR)",
      titleStart: "Votre Pass Réussite pour ",
      titleHighlight: "Dompter la Première Année",
      subtitle:
        "Bienvenue à l'Institut Saint Jean ! Pour votre rentrée, bénéficiez d'un accès direct et exclusif aux annales d'examens et contrôles continus conçus pour vous propulser vers l'excellence.",
    },
    {
      image: heroCampus,
      kicker: "Institut Universitaire Saint Jean",
      titleStart: "Préparez vos Évaluations avec ",
      titleHighlight: "Méthode et Rigueur",
      subtitle:
        "Consultez les archives validées par l'administration académique, suivez le calendrier des CC et organisez vos révisions personnelles.",
    },
    {
      image: heroTp,
      kicker: "Entraide & Excellence Académique",
      titleStart: "Consultez en Ligne ou ",
      titleHighlight: "Téléchargez vos Sujets en PDF",
      subtitle:
        "Prévisualisez chaque épreuve directement dans votre navigateur et téléchargez vos PDF pour réviser facilement en ligne et hors ligne.",
    },
  ],
  en: [
    {
      image: heroEtudiants,
      kicker: "Class of 2026 • Year 1 (Inge1 EN)",
      titleStart: "Your Success Pass to ",
      titleHighlight: "Master First-Year Engineering",
      subtitle:
        "Welcome to Saint Jean University Institute! Enjoy direct access to past exam papers, continuous assessments, and study resources tailored for the Anglophone engineering stream.",
    },
    {
      image: heroCampus,
      kicker: "Saint Jean University Institute",
      titleStart: "Prepare for Assessments with ",
      titleHighlight: "Method and Rigor",
      subtitle:
        "Browse verified academic archives, track the official CA schedule, and organize your personal revision workflow.",
    },
    {
      image: heroTp,
      kicker: "Peer Support & Academic Excellence",
      titleStart: "Preview Online or ",
      titleHighlight: "Download Exam Papers in PDF",
      subtitle:
        "Preview every past paper directly in your browser and download watermarked PDFs to study seamlessly online and offline.",
    },
  ],
};

const REGISTER_CAROUSEL_BY_SPACE: Record<RevisioSpace, CarouselSlide[]> = {
  fr: [
    {
      image: heroEtudiants,
      kicker: "Promotion 2026 • Niveau 1 (Inge1 FR)",
      titleStart: "Rejoignez la Communauté ",
      titleHighlight: "d'Excellence Saint Jean",
      subtitle:
        "Créez votre compte étudiant en quelques secondes pour débloquer l'accès intégral aux annales d'examens, contrôles continus et corrigés officiels.",
    },
    {
      image: heroCampus,
      kicker: "Institut Universitaire Saint Jean",
      titleStart: "Tous vos Outils de Révision ",
      titleHighlight: "au Même Endroit",
      subtitle:
        "Téléchargez directement vos épreuves en PDF, organisez vos favoris et suivez le calendrier des évaluations tout au long de votre première année.",
    },
    {
      image: heroTp,
      kicker: "Cycle Ingénieur • Promotion 2026",
      titleStart: "Entraide, Rigueur & ",
      titleHighlight: "Réussite Académique",
      subtitle:
        "Bénéficiez d'une plateforme sécurisée, intuitive et optimisée pour tous vos appareils, du smartphone à l'ordinateur.",
    },
  ],
  en: [
    {
      image: heroEtudiants,
      kicker: "Class of 2026 • Year 1 (Inge1 EN)",
      titleStart: "Join the Saint Jean ",
      titleHighlight: "Community of Excellence",
      subtitle:
        "Create your student account in seconds to unlock full access to past exam papers, continuous assessments, and official solutions.",
    },
    {
      image: heroCampus,
      kicker: "Saint Jean University Institute",
      titleStart: "All Your Revision Tools ",
      titleHighlight: "in One Place",
      subtitle:
        "Download past papers in PDF, organize your favorites, and follow the assessment calendar throughout your first engineering year.",
    },
    {
      image: heroTp,
      kicker: "Engineering Stream • Class of 2026",
      titleStart: "Collaboration, Rigor & ",
      titleHighlight: "Academic Success",
      subtitle:
        "Enjoy a secure, intuitive platform optimized for all your devices, from smartphones to laptops.",
    },
  ],
};

const ENTRY_COPY = {
  fr: {
    headerBadge: "Institut Saint Jean • Inge1 FR",
    headerRight: "Promotion 2026",
    mobileBadge: "Promotion 2026 • Inge1 FR",
    feature1Title: "Annales Spéciales",
    feature1Sub: "CC & examens classés",
    feature2Title: "Téléchargement PDF",
    feature2Sub: "Révisez hors ligne",
    feature3Title: "Planning & CC",
    feature3Sub: "Échéances officielles",
    carouselFooter: "Plateforme dédiée à la réussite de la promotion 2026 (Inge1 FR)",
    spaceSelectorLabel: "Espace académique",
    loginHeading: "Connexion Étudiant",
    loginSubheading: "Accédez aux épreuves et sujets d'Inge1 FR",
    forgotHeading: "Mot de passe oublié",
    forgotSubheading: "Recevez un code de vérification par e-mail ou SMS",
    newPasswordHeading: "Nouveau mot de passe",
    newPasswordSubheading: "Sécurisez l'accès à votre compte Inge1 FR",
    registerHeading: "Créer votre compte",
    registerSubheading: "Inscrivez-vous dans l'espace francophone Inge1 FR",
    emailLabel: "Adresse E-mail académique",
    emailPlaceholder: "votre.email@isj.cm",
    passwordLabel: "Mot de passe",
    forgotLink: "Mot de passe oublié ?",
    rememberDevice: "Rester connecté sur cet appareil",
    secureSession: "Session sécurisée",
    loginBtn: "Se connecter",
    loggingIn: "Connexion en cours...",
    noAccountYet: "Vous n'avez pas encore de compte étudiant ?",
    createAccountBtn: "Créer mon compte étudiant",
    alreadyHaveAccount: "Vous avez déjà un compte ?",
    signInBtn: "Se connecter",
    registerSubmitBtn: "Créer mon Compte",
    registering: "Création du compte...",
    securityRequirements: "Exigences de sécurité :",
    reqLength: "8+ caractères",
    reqLetters: "Contient des lettres",
    reqDigits: "Contient des chiffres",
    reqSymbol: "Symbole (bonus)",
    passwordMismatch: "Les deux mots de passe ne correspondent pas.",
    channelLabel: "Canal de réception du code",
    byEmail: "Par E-mail",
    bySms: "Par SMS",
    phoneLabel: "Numéro de téléphone",
    phoneHint: "Format Cameroun : composez vos 9 chiffres après +237",
    sendCode: "Envoyer code",
    resendCode: "Renvoyer",
    sendSms: "Envoyer SMS",
    resendSms: "Renvoyer SMS",
    codeLabel: "Code de vérification (6 chiffres)",
    verifyAndContinue: "Vérifier le code & continuer",
    verifying: "Vérification...",
    backToLogin: "Retour à la connexion",
    verifiedAccount: "Compte vérifié :",
    newPasswordLabel: "Nouveau mot de passe",
    confirmNewPasswordLabel: "Confirmer le mot de passe",
    savePasswordBtn: "Enregistrer le mot de passe",
    saving: "Enregistrement...",
    cancel: "Annuler",
  },
  en: {
    headerBadge: "Saint Jean Institute • Inge1 EN",
    headerRight: "Class of 2026",
    mobileBadge: "Class of 2026 • Inge1 EN",
    feature1Title: "Past Exam Papers",
    feature1Sub: "Sorted CAs & finals",
    feature2Title: "PDF Download",
    feature2Sub: "Study offline anytime",
    feature3Title: "CA Schedule",
    feature3Sub: "Official deadlines",
    carouselFooter: "Official revision platform for the Class of 2026 (Inge1 EN)",
    spaceSelectorLabel: "Academic space",
    loginHeading: "Student Sign In",
    loginSubheading: "Access past papers and resources for Inge1 EN",
    forgotHeading: "Forgot Password",
    forgotSubheading: "Receive a verification code by email or SMS",
    newPasswordHeading: "Create New Password",
    newPasswordSubheading: "Secure access to your Inge1 EN account",
    registerHeading: "Create Your Account",
    registerSubheading: "Register in the Anglophone Inge1 EN space",
    emailLabel: "Academic Email Address",
    emailPlaceholder: "your.email@isj.cm",
    passwordLabel: "Password",
    forgotLink: "Forgot password?",
    rememberDevice: "Stay signed in on this device",
    secureSession: "Secure session",
    loginBtn: "Sign In",
    loggingIn: "Signing in...",
    noAccountYet: "Don't have a student account yet?",
    createAccountBtn: "Create my student account",
    alreadyHaveAccount: "Already have an account?",
    signInBtn: "Sign In",
    registerSubmitBtn: "Create My Account",
    registering: "Creating account...",
    securityRequirements: "Security requirements:",
    reqLength: "8+ characters",
    reqLetters: "Contains letters",
    reqDigits: "Contains numbers",
    reqSymbol: "Symbol (bonus)",
    passwordMismatch: "Passwords do not match.",
    channelLabel: "Verification code channel",
    byEmail: "By Email",
    bySms: "By SMS",
    phoneLabel: "Phone Number",
    phoneHint: "Cameroon format: enter your 9 digits after +237",
    sendCode: "Send code",
    resendCode: "Resend",
    sendSms: "Send SMS",
    resendSms: "Resend SMS",
    codeLabel: "Verification code (6 digits)",
    verifyAndContinue: "Verify code & continue",
    verifying: "Verifying...",
    backToLogin: "Back to Sign In",
    verifiedAccount: "Verified account:",
    newPasswordLabel: "New password",
    confirmNewPasswordLabel: "Confirm new password",
    savePasswordBtn: "Save new password",
    saving: "Saving...",
    cancel: "Cancel",
  },
};

const EntryLogo: React.FC = () => (
  <div className="flex items-center space-x-3 select-none">
    <div className="w-10 h-10 rounded-2xl bg-blue-600 shadow-sm ring-1 ring-blue-700/30 flex items-center justify-center text-white relative overflow-hidden shrink-0">
      <svg
        className="w-5.5 h-5.5 relative z-10 text-white"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M7 7.5C7 6.67157 7.67157 6 8.5 6H18L24 12V25.5C24 26.3284 23.3284 27 22.5 27H8.5C7.67157 27 7 26.3284 7 25.5V7.5Z"
          fill="#0C4A6E"
          stroke="#7DD3FC"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M18 6V12H24"
          stroke="#7DD3FC"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="10"
          y1="15.5"
          x2="18"
          y2="15.5"
          stroke="#E0F2FE"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <line
          x1="10"
          y1="19"
          x2="16"
          y2="19"
          stroke="#BAE6FD"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="20.5" cy="15.5" r="5.5" fill="#1D4ED8" stroke="white" strokeWidth="1.8" />
        <line
          x1="24.5"
          y1="19.5"
          x2="28"
          y2="23"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M17.7 12.7C18.6 11.9 19.8 11.5 21 11.8"
          stroke="#BAE6FD"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <circle cx="11" cy="22.5" r="1.2" fill="#FBBF24" />
      </svg>
    </div>
    <span className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
      Revisio<span className="text-blue-600 font-extrabold">.</span>
    </span>
  </div>
);

const InlineSpinner: React.FC = () => (
  <svg
    className="animate-spin h-4 w-4 text-white"
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
  >
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

export interface EntryGatewayProps {
  initialMode?: "login" | "register";
  initialSpace?: RevisioSpace;
  notice?: string | null;
  onAuthenticated: (space: RevisioSpace) => void;
}

export const EntryGateway: React.FC<EntryGatewayProps> = ({
  initialMode = "login",
  initialSpace,
  notice,
  onAuthenticated,
}) => {
  const [space, setSpace] = useState<RevisioSpace>(() =>
    initialSpace || getRememberedSpace()
  );
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [authStep, setAuthStep] = useState<"login" | "verify-code" | "new-password">(
    "login"
  );

  // Carousel state (continuous scrolling of campus images)
  const [currentSlide, setCurrentSlide] = useState(0);

  // Shared form fields
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [email, setEmail] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [telephoneReset, setTelephoneReset] = useState("+237");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmMotDePasse, setConfirmMotDePasse] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Forgot password steps
  const [resetMethod, setResetMethod] = useState<"email" | "sms">("email");
  const [codeSent, setCodeSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [verifiedResetToken, setVerifiedResetToken] = useState<string | null>(null);
  const [verifiedAccountLabel, setVerifiedAccountLabel] = useState<string>("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Feedback & animation
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(notice || null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  const carouselSlides =
    mode === "register"
      ? REGISTER_CAROUSEL_BY_SPACE[space]
      : LOGIN_CAROUSEL_BY_SPACE[space];

  // Automatic continuous image slideshow every 6.5s
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % carouselSlides.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [carouselSlides.length]);

  useEffect(() => {
    setRememberedSpace(space);
  }, [space]);

  const copy = ENTRY_COPY[space];
  const fields = REGISTRATION_FIELDS_BY_SPACE[space];
  const activeSlide = carouselSlides[currentSlide % carouselSlides.length];

  const triggerShake = () => {
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 450);
  };

  const handleSelectSpace = (nextSpace: RevisioSpace) => {
    setSpace(nextSpace);
    setRememberedSpace(nextSpace);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const extractLocalPhoneDigits = (rawValue: string): string => {
    let digits = rawValue.replace(/\D/g, "");
    if (digits.startsWith("00237") && digits.length > 9) {
      digits = digits.slice(5);
    } else if (digits.startsWith("237") && digits.length > 9) {
      digits = digits.slice(3);
    }
    return digits.slice(0, 9);
  };

  // Password validation for Register
  const hasMinLength = motDePasse.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(motDePasse);
  const hasDigit = /[0-9]/.test(motDePasse);
  const hasSpecial = /[^a-zA-Z0-9\s]/.test(motDePasse);
  const isRegisterPasswordValid = hasMinLength && hasLetter && hasDigit;
  const registerPasswordsMismatch =
    confirmMotDePasse !== "" && motDePasse !== confirmMotDePasse;
  const telephoneIsValid = phoneDigits === "" || /^[0-9]{9}$/.test(phoneDigits);

  // Password validation for Reset
  const resetHasMinLength = newPassword.length >= 8;
  const resetHasLetter = /[a-zA-Z]/.test(newPassword);
  const resetHasDigit = /[0-9]/.test(newPassword);
  const resetHasSpecial = /[^a-zA-Z0-9\s]/.test(newPassword);
  const isNewPasswordValid = resetHasMinLength && resetHasLetter && resetHasDigit;
  const resetPasswordsMismatch =
    confirmNewPassword !== "" && newPassword !== confirmNewPassword;

  // ---------------------------------------------------------------------------
  // LOGIN HANDLER (Isolated per space)
  // ---------------------------------------------------------------------------
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !motDePasse) {
      setErrorMsg(
        space === "en"
          ? "Please enter your email address and password."
          : "Veuillez saisir votre adresse e-mail et votre mot de passe."
      );
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const response = await fetch(`/api/${space}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Revisio-Space": space,
        },
        body: JSON.stringify({
          email: trimmedEmail,
          motDePasse,
          rememberMe,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message ||
            data.error ||
            (space === "en"
              ? "This account does not exist in the Inge1 EN space. Please check the selected space or create an account."
              : "Ce compte n'existe pas dans l'espace Inge1 FR. Vérifiez l'espace sélectionné ou créez un compte.")
        );
      }

      saveSpaceSession(space, {
        token: data.token,
        deviceSessionToken: data.deviceSessionToken || data.refreshToken,
        refreshToken: data.refreshToken || data.deviceSessionToken,
        deviceId: data.deviceId,
        sessionId: data.sessionId,
        user: data.user,
        rememberMe,
      });
      onAuthenticated(space);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (space === "en"
            ? "Invalid credentials. Please check your email, password, and selected space."
            : "Identifiants incorrects. Veuillez vérifier votre e-mail, votre mot de passe et l'espace sélectionné.")
      );
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // REGISTER HANDLER (Isolated per space)
  // ---------------------------------------------------------------------------
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!nom.trim() || !prenom.trim() || !email.trim()) {
      setErrorMsg(
        space === "en"
          ? "Please fill in your last name, first name, and academic email."
          : "Veuillez renseigner votre nom, votre prénom et votre adresse e-mail."
      );
      triggerShake();
      return;
    }
    if (!telephoneIsValid) {
      setErrorMsg(
        space === "en"
          ? "Incomplete phone number: enter your 9 digits after +237 (or leave blank)."
          : "Numéro de téléphone incomplet : saisissez vos 9 chiffres après +237 (ou laissez ce champ vide)."
      );
      triggerShake();
      return;
    }
    if (!isRegisterPasswordValid) {
      setErrorMsg(
        space === "en"
          ? "Password must contain at least 8 characters with letters and numbers."
          : "Le mot de passe doit contenir au moins 8 caractères, des lettres et des chiffres."
      );
      triggerShake();
      return;
    }
    if (motDePasse !== confirmMotDePasse) {
      setErrorMsg(copy.passwordMismatch);
      triggerShake();
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/${space}/auth/register`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Revisio-Space": space,
        },
        body: JSON.stringify({
          nom: nom.trim().toUpperCase(),
          prenom: prenom.trim(),
          email: email.trim().toLowerCase(),
          telephone: phoneDigits ? `+237${phoneDigits}` : undefined,
          motDePasse,
          role: "Etudiant",
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message ||
            data.error ||
            (space === "en"
              ? "This email address is already in use."
              : "Cette adresse e-mail est déjà utilisée.")
        );
      }

      saveSpaceSession(space, {
        token: data.token,
        deviceSessionToken: data.deviceSessionToken || data.refreshToken,
        refreshToken: data.refreshToken || data.deviceSessionToken,
        deviceId: data.deviceId,
        sessionId: data.sessionId,
        user: data.user,
        rememberMe: true,
      });
      onAuthenticated(space);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (space === "en" ? "Registration failed." : "Échec de l'inscription.")
      );
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // FORGOT PASSWORD HANDLERS (Step 1: Send/Verify Code -> Step 2: New Password)
  // ---------------------------------------------------------------------------
  const sendResetCode = async (methodOverride?: "email" | "sms") => {
    const activeMethod = methodOverride ?? resetMethod;
    if (activeMethod === "email") {
      if (!email.trim()) {
        setErrorMsg(
          space === "en"
            ? "Please enter your email address to receive your verification code."
            : "Veuillez saisir votre adresse e-mail pour recevoir votre code de vérification."
        );
        triggerShake();
        return;
      }
    } else {
      const cleanDigits = telephoneReset.replace(/\D/g, "");
      if (cleanDigits.length < 9) {
        setErrorMsg(
          space === "en"
            ? "Please enter a valid phone number (e.g. +2376XXXXXXXX)."
            : "Veuillez saisir un numéro de téléphone valide (ex : +2376XXXXXXXX)."
        );
        triggerShake();
        return;
      }
    }

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload =
        activeMethod === "email"
          ? { email: email.trim() }
          : { telephone: telephoneReset.trim() };
      const res = await fetch(`/api/${space}/auth/forgot-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Revisio-Space": space,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || "Unable to send verification code.");
      }
      setCodeSent(true);
      setSuccessMsg(data.message);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to send verification code.");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPasswordClick = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setResetCode("");
    setVerifiedResetToken(null);
    setCodeSent(false);
    setAuthStep("verify-code");
    if (resetMethod === "email" && email.trim()) {
      await sendResetCode("email");
    }
  };

  const handleVerifyCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetCode.trim() || resetCode.trim().length < 6) {
      setErrorMsg(
        space === "en"
          ? "Please enter the 6-digit verification code."
          : "Veuillez saisir le code de vérification à 6 chiffres."
      );
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload =
        resetMethod === "email"
          ? { email: email.trim(), code: resetCode.trim() }
          : { telephone: telephoneReset.trim(), code: resetCode.trim() };
      const res = await fetch(`/api/${space}/auth/verify-reset-code`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Revisio-Space": space,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || "Invalid or expired verification code.");
      }
      setVerifiedResetToken(data.resetToken || resetCode.trim());
      if (data.email) setEmail(data.email);
      setVerifiedAccountLabel(
        resetMethod === "sms"
          ? `${data.telephone || telephoneReset.trim()} (${data.email || ""})`
          : data.email || email.trim()
      );
      setSuccessMsg(data.message);
      setAuthStep("new-password");
    } catch (err: any) {
      setErrorMsg(err?.message || "Invalid or expired verification code.");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isNewPasswordValid) {
      setErrorMsg(
        space === "en"
          ? "The new password must meet all security requirements."
          : "Le nouveau mot de passe doit respecter tous les critères de sécurité."
      );
      triggerShake();
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg(copy.passwordMismatch);
      triggerShake();
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const tokenOrCode = verifiedResetToken || resetCode.trim();
      const payload =
        resetMethod === "sms" && !email.trim()
          ? {
              telephone: telephoneReset.trim(),
              code: tokenOrCode,
              nouveauMotDePasse: newPassword,
            }
          : {
              email: email.trim() || undefined,
              telephone: resetMethod === "sms" ? telephoneReset.trim() : undefined,
              code: tokenOrCode,
              nouveauMotDePasse: newPassword,
            };
      const res = await fetch(`/api/${space}/auth/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Revisio-Space": space,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || "Unable to reset password.");
      }
      setSuccessMsg(data.message);
      setMotDePasse("");
      setResetCode("");
      setVerifiedResetToken(null);
      setNewPassword("");
      setConfirmNewPassword("");
      setCodeSent(false);
      setAuthStep("login");
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to reset password.");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100svh] w-full flex items-center justify-center py-6 sm:py-10 px-3 sm:px-6 bg-slate-50 dark:bg-slate-950 font-sans overflow-hidden">
      {/* Fond ambiant SVG doux à mouvement lent (non intrusif) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
      >
        <svg
          className="w-full h-full opacity-80 dark:opacity-55"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <filter id="entry-ambient-blur" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="65" />
            </filter>
            <radialGradient id="entry-blob-grad-1" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.26" />
              <stop offset="65%" stopColor="#60a5fa" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="entry-blob-grad-2" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.22" />
              <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="entry-blob-grad-3" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.16" />
              <stop offset="65%" stopColor="#6366f1" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#c7d2fe" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g filter="url(#entry-ambient-blur)">
            <path
              className="animate-isj-blob-1"
              fill="url(#entry-blob-grad-1)"
              d="M260,180 C380,90 540,110 610,230 C680,350 610,510 480,560 C350,610 190,540 140,410 C90,280 140,270 260,180 Z"
            />
            <path
              className="animate-isj-blob-2"
              fill="url(#entry-blob-grad-2)"
              d="M1060,150 C1210,120 1330,240 1310,390 C1290,540 1150,650 1000,620 C850,590 770,450 810,310 C850,170 910,180 1060,150 Z"
            />
            <path
              className="animate-isj-blob-3"
              fill="url(#entry-blob-grad-3)"
              d="M680,520 C820,460 970,550 990,680 C1010,810 880,910 730,890 C580,870 480,760 520,640 C560,520 540,580 680,520 Z"
            />
          </g>
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-5xl mx-auto">
        {/* CARTE PRINCIPALE DOUCE & ÉPURÉE AVEC CARROUSEL D'IMAGES CONTINU */}
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-xl shadow-slate-200/60 dark:shadow-slate-950 overflow-hidden flex flex-col lg:grid lg:grid-cols-12">
          {/* ========================================================== */}
          {/* 1. PANNEAU CARROUSEL D'IMAGES (DESKTOP lg:col-span-7)       */}
          {/* ========================================================== */}
          <div className="hidden lg:flex lg:col-span-7 relative min-h-[600px] flex-col justify-between p-8 xl:p-10 text-white overflow-hidden bg-slate-950">
            {/* Défilement continu des images d'arrière-plan */}
            <div className="absolute inset-0 z-0">
              {carouselSlides.map((slide, index) => (
                <div
                  key={index}
                  className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                    index === currentSlide % carouselSlides.length
                      ? "opacity-100"
                      : "opacity-0 pointer-events-none"
                  }`}
                >
                  <img
                    src={slide.image}
                    alt={`${slide.titleStart}${slide.titleHighlight}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center scale-105 transition-transform duration-[7000ms] ease-out"
                  />
                </div>
              ))}
              {/* Voile protecteur doux pour haute lisibilité */}
              <div className="absolute inset-0 bg-slate-950/50" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/40" />
            </div>

            {/* En-tête institutionnel */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-xs font-semibold text-white">
                <GraduationCap className="w-3.5 h-3.5 text-sky-300" />
                <span>{copy.headerBadge}</span>
              </div>
              <span className="text-xs font-semibold text-slate-200 tracking-wide">
                {copy.headerRight}
              </span>
            </div>

            {/* Contenu de présentation académique */}
            <div className="relative z-10 my-auto py-6 space-y-5">
              <div className="space-y-2.5 max-w-lg">
                <p className="text-xs font-bold text-sky-300 uppercase tracking-wider">
                  {activeSlide.kicker}
                </p>
                <h1 className="text-2xl xl:text-3xl font-extrabold tracking-tight text-white leading-tight drop-shadow-sm">
                  {activeSlide.titleStart}
                  <span className="text-amber-300">{activeSlide.titleHighlight}</span>
                </h1>
                <p className="text-sm text-slate-200/95 leading-relaxed">
                  {activeSlide.subtitle}
                </p>
              </div>

              {/* 3 Cartes de fonctionnalités clés */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div className="p-3 rounded-2xl bg-slate-900/60 border border-white/15 backdrop-blur-md flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/25 border border-blue-400/30 flex items-center justify-center text-blue-200 shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white tracking-tight truncate">
                      {copy.feature1Title}
                    </h4>
                    <p className="text-[11px] text-slate-300 truncate">
                      {copy.feature1Sub}
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-900/60 border border-white/15 backdrop-blur-md flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/25 border border-blue-400/30 flex items-center justify-center text-blue-200 shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white tracking-tight truncate">
                      {copy.feature2Title}
                    </h4>
                    <p className="text-[11px] text-slate-300 truncate">
                      {copy.feature2Sub}
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-900/60 border border-white/15 backdrop-blur-md flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/25 border border-blue-400/30 flex items-center justify-center text-blue-200 shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white tracking-tight truncate">
                      {copy.feature3Title}
                    </h4>
                    <p className="text-[11px] text-slate-300 truncate">
                      {copy.feature3Sub}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Contrôles du carrousel */}
            <div className="relative z-10 flex items-center justify-between gap-4 pt-4 border-t border-white/15">
              <span className="text-xs text-slate-300">{copy.carouselFooter}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentSlide(
                      (prev) => (prev - 1 + carouselSlides.length) % carouselSlides.length
                    )
                  }
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                  title="Previous slide"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentSlide((prev) => (prev + 1) % carouselSlides.length)
                  }
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                  title="Next slide"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5 ml-1">
                  {carouselSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentSlide(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === currentSlide % carouselSlides.length
                          ? "w-4 bg-amber-300"
                          : "w-1.5 bg-white/35 hover:bg-white/60"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================== */}
          {/* 2. BANNIÈRE CARROUSEL MOBILE (< lg) : DÉFILEMENT CONTINU    */}
          {/* ========================================================== */}
          <div className="lg:hidden relative h-52 sm:h-60 overflow-hidden text-white flex flex-col justify-between p-4 sm:p-6 bg-slate-950">
            <div className="absolute inset-0 z-0">
              {carouselSlides.map((slide, index) => (
                <div
                  key={index}
                  className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                    index === currentSlide % carouselSlides.length
                      ? "opacity-100"
                      : "opacity-0 pointer-events-none"
                  }`}
                >
                  <img
                    src={slide.image}
                    alt={`${slide.titleStart}${slide.titleHighlight}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              ))}
              <div className="absolute inset-0 bg-slate-950/50" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/30" />
            </div>

            {/* En-tête mobile */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-sky-200 bg-sky-500/25 border border-sky-400/30 px-2.5 py-0.5 rounded-full backdrop-blur-md">
                {copy.mobileBadge}
              </span>
              <div className="flex items-center gap-1">
                {carouselSlides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentSlide(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === currentSlide % carouselSlides.length
                        ? "w-4 bg-amber-300"
                        : "w-1.5 bg-white/40"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Titre et fonctionnalités en badges doux */}
            <div className="relative z-10 space-y-1.5">
              <h2 className="text-base sm:text-xl font-extrabold text-white tracking-tight leading-snug drop-shadow-sm">
                {activeSlide.titleStart}
                <span className="text-amber-300">{activeSlide.titleHighlight}</span>
              </h2>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-200 bg-black/40 backdrop-blur-md px-2 py-0.5 rounded-lg border border-white/10">
                  <BookOpen className="w-3 h-3 text-sky-300" />
                  {copy.feature1Title}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-200 bg-black/40 backdrop-blur-md px-2 py-0.5 rounded-lg border border-white/10">
                  <Download className="w-3 h-3 text-sky-300" />
                  {copy.feature2Title}
                </span>
              </div>
            </div>
          </div>

          {/* ========================================================== */}
          {/* 3. COLONNE FORMULAIRE DOUCE & ÉPURÉE (lg:col-span-5)        */}
          {/* ========================================================== */}
          <div className="lg:col-span-5 p-5 sm:p-8 xl:p-9 flex flex-col justify-center bg-white dark:bg-slate-900">
            <motion.div
              animate={isShaking ? { x: [0, -10, 10, -6, 6, -3, 3, 0] } : {}}
              transition={{ duration: 0.4, ease: "easeInOut" }}
              className="w-full space-y-4"
            >
              {/* En-tête épuré et centré (identique à LoginView / RegisterView) */}
              <div className="flex flex-col items-center justify-center text-center space-y-2">
                <EntryLogo />
                <div className="space-y-0.5">
                  <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {mode === "register"
                      ? copy.registerHeading
                      : authStep === "login"
                      ? copy.loginHeading
                      : authStep === "verify-code"
                      ? copy.forgotHeading
                      : copy.newPasswordHeading}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {mode === "register"
                      ? copy.registerSubheading
                      : authStep === "login"
                      ? copy.loginSubheading
                      : authStep === "verify-code"
                      ? copy.forgotSubheading
                      : copy.newPasswordSubheading}
                  </p>
                </div>
              </div>

              {/* Sélecteur d'espace doux et bien visible (Inge1 FR / Inge1 EN) */}
              <div
                role="radiogroup"
                aria-label={copy.spaceSelectorLabel}
                className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={space === "fr"}
                  onClick={() => handleSelectSpace("fr")}
                  className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    space === "fr"
                      ? "bg-white dark:bg-slate-900 text-blue-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-slate-700"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <span>Inge1 FR</span>
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    • FR
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={space === "en"}
                  onClick={() => handleSelectSpace("en")}
                  className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    space === "en"
                      ? "bg-white dark:bg-slate-900 text-blue-900 dark:text-white shadow-xs ring-1 ring-slate-200/80 dark:ring-slate-700"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <span>Inge1 EN</span>
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    • EN
                  </span>
                </button>
              </div>

              {/* Message de succès */}
              {successMsg && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-semibold flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{successMsg}</span>
                </div>
              )}

              {/* Message d'erreur */}
              {errorMsg && (
                <div className="p-3.5 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-200 rounded-2xl text-xs font-semibold flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* ==================================================== */}
              {/* MODE CONNEXION — ÉTAPE 1 : CONNEXION PRINCIPALE      */}
              {/* ==================================================== */}
              {mode === "login" && authStep === "login" && (
                <form onSubmit={handleLoginSubmit} className="space-y-4 text-sm">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {copy.emailLabel}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder={copy.emailPlaceholder}
                        className="w-full h-11 pl-10 pr-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-base sm:text-sm transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="block font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-300"
                      >
                        {copy.passwordLabel}
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPasswordClick}
                        className="text-xs font-bold text-blue-900 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {copy.forgotLink}
                      </button>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={motDePasse}
                        onChange={(e) => {
                          setMotDePasse(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="••••••••"
                        className="w-full h-11 pl-10 pr-11 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-base sm:text-sm transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Option de connexion persistante sur cet appareil */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <label
                      htmlFor="login-remember-device"
                      className="inline-flex items-center gap-2.5 cursor-pointer select-none group"
                    >
                      <input
                        id="login-remember-device"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-900 focus:ring-blue-600 cursor-pointer accent-blue-900"
                      />
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                        {copy.rememberDevice}
                      </span>
                    </label>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 px-2 py-0.5 rounded-md">
                      {copy.secureSession}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 group cursor-pointer mt-2 text-sm"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <InlineSpinner />
                        <span>{copy.loggingIn}</span>
                      </span>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>{copy.loginBtn}</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* ==================================================== */}
              {/* MODE CONNEXION — ÉTAPE 2 : RÉINITIALISATION (CODE)   */}
              {/* ==================================================== */}
              {mode === "login" && authStep === "verify-code" && (
                <form onSubmit={handleVerifyCodeSubmit} className="space-y-4 text-sm">
                  <div>
                    <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1.5">
                      {copy.channelLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setResetMethod("email");
                          setErrorMsg(null);
                          setSuccessMsg(null);
                          setResetCode("");
                          setCodeSent(false);
                        }}
                        className={`h-9 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          resetMethod === "email"
                            ? "bg-blue-900 text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{copy.byEmail}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetMethod("sms");
                          setErrorMsg(null);
                          setSuccessMsg(null);
                          setResetCode("");
                          setCodeSent(false);
                        }}
                        className={`h-9 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          resetMethod === "sms"
                            ? "bg-blue-900 text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{copy.bySms}</span>
                      </button>
                    </div>
                  </div>

                  {resetMethod === "email" ? (
                    <div>
                      <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1.5">
                        {copy.emailLabel}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                            <Mail className="w-4 h-4" />
                          </div>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder={copy.emailPlaceholder}
                            className="w-full h-11 pl-10 pr-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 text-base sm:text-sm transition-all"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isLoading || !email.trim()}
                          onClick={() => sendResetCode("email")}
                          className="h-11 px-3.5 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl transition-all shrink-0 text-xs cursor-pointer shadow-xs"
                        >
                          {codeSent ? copy.resendCode : copy.sendCode}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1.5">
                        {copy.phoneLabel}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                            <Phone className="w-4 h-4" />
                          </div>
                          <input
                            type="tel"
                            required
                            value={telephoneReset}
                            onChange={(e) => {
                              setTelephoneReset(e.target.value);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder="+2376XXXXXXXX"
                            className="w-full h-11 pl-10 pr-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 text-base sm:text-sm transition-all"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={
                            isLoading || telephoneReset.replace(/\D/g, "").length < 9
                          }
                          onClick={() => sendResetCode("sms")}
                          className="h-11 px-3.5 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl transition-all shrink-0 text-xs cursor-pointer shadow-xs"
                        >
                          {codeSent ? copy.resendSms : copy.sendSms}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {copy.phoneHint}
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1.5">
                      {copy.codeLabel}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-blue-700 dark:text-blue-400">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        maxLength={10}
                        value={resetCode}
                        onChange={(e) => {
                          setResetCode(e.target.value.replace(/\D/g, ""));
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="123456"
                        className="w-full h-11 pl-10 pr-4 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white tracking-widest font-mono text-base sm:text-sm placeholder:font-sans placeholder:tracking-normal placeholder:text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || resetCode.trim().length < 6}
                    className="w-full h-11 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <InlineSpinner />
                        <span>{copy.verifying}</span>
                      </span>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4" />
                        <span>{copy.verifyAndContinue}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setAuthStep("login");
                    }}
                    className="w-full h-8 text-slate-500 hover:text-slate-800 dark:hover:text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{copy.backToLogin}</span>
                  </button>
                </form>
              )}

              {/* ==================================================== */}
              {/* MODE CONNEXION — ÉTAPE 3 : NOUVEAU MOT DE PASSE      */}
              {/* ==================================================== */}
              {mode === "login" && authStep === "new-password" && (
                <form onSubmit={handleSaveNewPassword} className="space-y-4 text-sm">
                  <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 flex items-center gap-2 text-xs text-blue-950 dark:text-blue-200">
                    <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                    <span className="truncate">
                      {copy.verifiedAccount}{" "}
                      <strong className="font-bold">
                        {verifiedAccountLabel || email || telephoneReset}
                      </strong>
                    </span>
                  </div>

                  <div>
                    <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1.5">
                      {copy.newPasswordLabel}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showNewPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="••••••••"
                        className="w-full h-11 pl-10 pr-11 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 text-base sm:text-sm transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div className="mt-2.5 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                      <p className="font-bold text-[11px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                        {copy.securityRequirements}
                      </p>
                      <div className="grid grid-cols-2 gap-1 text-[11px]">
                        <div
                          className={`flex items-center gap-1.5 ${
                            resetHasMinLength
                              ? "text-emerald-600 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {resetHasMinLength ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <X className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copy.reqLength}</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            resetHasLetter
                              ? "text-emerald-600 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {resetHasLetter ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <X className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copy.reqLetters}</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            resetHasDigit
                              ? "text-emerald-600 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {resetHasDigit ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <X className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copy.reqDigits}</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            resetHasSpecial
                              ? "text-emerald-600 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{copy.reqSymbol}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1.5">
                      {copy.confirmNewPasswordLabel}
                    </label>
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full h-11 px-3.5 bg-slate-50 dark:bg-slate-800/80 border rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none text-base sm:text-sm transition-all ${
                        resetPasswordsMismatch
                          ? "border-red-400"
                          : "border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-600"
                      }`}
                    />
                    {resetPasswordsMismatch && (
                      <p className="text-[11px] font-semibold text-red-600 mt-1">
                        {copy.passwordMismatch}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <InlineSpinner />
                        <span>{copy.saving}</span>
                      </span>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{copy.savePasswordBtn}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setAuthStep("login");
                    }}
                    className="w-full h-8 text-slate-500 hover:text-slate-800 dark:hover:text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{copy.cancel}</span>
                  </button>
                </form>
              )}

              {/* ==================================================== */}
              {/* MODE INSCRIPTION (MODULAR FIELDS BY SPACE)           */}
              {/* ==================================================== */}
              {mode === "register" && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5 text-sm">
                  {/* Ligne Nom & Prénom */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {fields
                      .filter((f) => f.id === "nom" || f.id === "prenom")
                      .map((field) => (
                        <div key={field.id}>
                          <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1">
                            {field.label}
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                              <UserIcon className="w-4 h-4" />
                            </div>
                            <input
                              type="text"
                              required={field.required}
                              value={field.id === "nom" ? nom : prenom}
                              onChange={(e) => {
                                if (field.id === "nom") setNom(e.target.value);
                                else setPrenom(e.target.value);
                                if (errorMsg) setErrorMsg(null);
                              }}
                              placeholder={field.placeholder}
                              className="w-full h-10 sm:h-11 pl-9 pr-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-base sm:text-sm transition-all"
                            />
                          </div>
                        </div>
                      ))}
                  </div>

                  {/* Champ Adresse E-mail académique */}
                  {fields
                    .filter((f) => f.id === "email")
                    .map((field) => (
                      <div key={field.id}>
                        <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1">
                          {field.label}
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                            <Mail className="w-4 h-4" />
                          </div>
                          <input
                            type="email"
                            required={field.required}
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder={field.placeholder}
                            className="w-full h-10 sm:h-11 pl-9 pr-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-base sm:text-sm transition-all"
                          />
                        </div>
                      </div>
                    ))}

                  {/* Champ Numéro de téléphone (+237) */}
                  {fields
                    .filter((f) => f.id === "telephone")
                    .map((field) => (
                      <div key={field.id}>
                        <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1">
                          {field.label}
                        </label>
                        <div
                          className={`flex items-stretch bg-slate-50 dark:bg-slate-800/80 border rounded-xl overflow-hidden transition-all focus-within:ring-2 focus-within:ring-blue-600 focus-within:border-transparent h-10 sm:h-11 ${
                            !telephoneIsValid
                              ? "border-red-400 ring-1 ring-red-300"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          <span className="flex items-center px-3 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 select-none">
                            <Phone className="w-3.5 h-3.5 mr-1 text-slate-400" />
                            +237
                          </span>
                          <input
                            type="tel"
                            value={phoneDigits}
                            onChange={(e) => {
                              setPhoneDigits(extractLocalPhoneDigits(e.target.value));
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder={field.placeholder}
                            inputMode="numeric"
                            maxLength={18}
                            className="w-full px-3 bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none text-base sm:text-sm"
                          />
                        </div>
                        {field.helpText && (
                          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                            {field.helpText}
                          </p>
                        )}
                      </div>
                    ))}

                  {/* Champ Mot de passe */}
                  {fields
                    .filter((f) => f.id === "motDePasse")
                    .map((field) => (
                      <div key={field.id}>
                        <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1">
                          {field.label}
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                            <Lock className="w-4 h-4" />
                          </div>
                          <input
                            type={showPassword ? "text" : "password"}
                            required={field.required}
                            minLength={8}
                            value={motDePasse}
                            onChange={(e) => {
                              setMotDePasse(e.target.value);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder={field.placeholder}
                            className="w-full h-10 sm:h-11 pl-9 pr-10 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-base sm:text-sm transition-all"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 right-0 w-10 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {/* Checklist des critères de mot de passe */}
                        <div className="mt-2 p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                          <span className="font-bold text-slate-600 dark:text-slate-400 block text-[10px] uppercase tracking-wider">
                            {copy.securityRequirements}
                          </span>
                          <div className="grid grid-cols-2 gap-1 text-[11px]">
                            <div
                              className={`flex items-center gap-1.5 ${
                                hasMinLength
                                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                  : "text-rose-500"
                              }`}
                            >
                              {hasMinLength ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <X className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{copy.reqLength}</span>
                            </div>
                            <div
                              className={`flex items-center gap-1.5 ${
                                hasLetter
                                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                  : "text-rose-500"
                              }`}
                            >
                              {hasLetter ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <X className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{copy.reqLetters}</span>
                            </div>
                            <div
                              className={`flex items-center gap-1.5 ${
                                hasDigit
                                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                  : "text-rose-500"
                              }`}
                            >
                              {hasDigit ? (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <X className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{copy.reqDigits}</span>
                            </div>
                            <div
                              className={`flex items-center gap-1.5 ${
                                hasSpecial
                                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                  : "text-slate-400 dark:text-slate-500"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>{copy.reqSymbol}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}

                  {/* Champ Confirmer le mot de passe */}
                  {fields
                    .filter((f) => f.id === "confirmMotDePasse")
                    .map((field) => (
                      <div key={field.id}>
                        <label className="block font-semibold text-xs text-slate-700 dark:text-slate-300 mb-1">
                          {field.label}
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                            <Lock className="w-4 h-4" />
                          </div>
                          <input
                            type={showConfirmPassword ? "text" : "password"}
                            required={field.required}
                            value={confirmMotDePasse}
                            onChange={(e) => {
                              setConfirmMotDePasse(e.target.value);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            placeholder={field.placeholder}
                            className={`w-full h-10 sm:h-11 pl-9 pr-10 bg-slate-50 dark:bg-slate-800/80 border rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none text-base sm:text-sm transition-all ${
                              registerPasswordsMismatch
                                ? "border-red-400 ring-1 ring-red-300"
                                : "border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-600"
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShowConfirmPassword(!showConfirmPassword)
                            }
                            className="absolute inset-y-0 right-0 w-10 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        {registerPasswordsMismatch && (
                          <p className="mt-1 text-xs font-semibold text-red-600">
                            {copy.passwordMismatch}
                          </p>
                        )}
                      </div>
                    ))}

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 active:scale-[0.99] cursor-pointer mt-2"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <InlineSpinner />
                        <span>{copy.registering}</span>
                      </span>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>{copy.registerSubmitBtn}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Pied du formulaire : Basculer entre Connexion et Inscription */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-center">
                {mode === "login" ? (
                  <>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {copy.noAccountYet}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setMode("register");
                      }}
                      className="w-full h-10 sm:h-11 px-4 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <UserPlus className="w-4 h-4 text-blue-900 dark:text-blue-400" />
                      <span>{copy.createAccountBtn}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {copy.alreadyHaveAccount}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setAuthStep("login");
                        setMode("login");
                      }}
                      className="w-full h-10 px-4 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <LogIn className="w-3.5 h-3.5 text-blue-900 dark:text-blue-400" />
                      <span>{copy.signInBtn}</span>
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
};
