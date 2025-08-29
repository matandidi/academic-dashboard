import React, { useState, useMemo, useEffect, useRef, useContext, createContext } from 'react';
import { createRoot } from 'react-dom/client';
import { Chart, LineController, LineElement, PointElement, LinearScale, Title, Tooltip, Legend, TimeScale } from 'chart.js';
import 'chartjs-adapter-date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

Chart.register(LineController, LineElement, PointElement, LinearScale, Title, Tooltip, Legend, TimeScale);

// --- TYPES ---
type CourseStatus = 'exempt' | 'completed' | 'remaining' | 'scheduled';

type Course = {
  code: string;
  name: string;
  year: number; 
  semester: string;
  credits: number;
  type: 'חובה' | 'בחירה';
  status: CourseStatus;
  prereqCodes: string[];
  coreqCodes: string[];
  englishContent: boolean;
};

type Curriculum = {
  title:string;
  years: { year: number, name: string}[];
  courses: Course[];
  settings: {
    englishContentRequired: number;
    electiveCoursesRequired: number;
  };
};

type ProgressHistoryEntry = {
    timestamp: number;
    completedCredits: number;
    completedElective: number;
    completedEnglish: number;
};

type EventLogEntry = {
    timestamp: number;
    courseCode: string;
    courseName: string;
    fromStatus: CourseStatus;
    toStatus: CourseStatus;
};

type Toast = {
    id: number;
    message: string;
    type: 'info' | 'success';
};

type CurriculumContextType = {
    curriculum: Curriculum;
    summary: ReturnType<typeof calculateSummary>;
    progressHistory: ProgressHistoryEntry[];
    eventLog: EventLogEntry[];
    toasts: Toast[];
    isDarkMode: boolean;
    handleStatusChange: (courseCode: string, newStatus: CourseStatus) => void;
    getMissingPrerequisites: (course: Course) => string[];
    updateEvent: (originalTimestamp: number, courseCode: string, updatedData: Omit<EventLogEntry, 'courseCode' | 'courseName'>) => void;
    deleteEvent: (timestamp: number, courseCode: string) => void;
    removeToast: (id: number) => void;
    toggleDarkMode: () => void;
};


// --- MASTER DATA SOURCE ---
const curriculumMasterData: Curriculum = {
  title: "תואר ראשון במערכות מידע (B.Sc.)",
  years: [{year: 1, name: "שנה א'"}, {year: 2, name: "שנה ב'"}, {year: 3, name: "שנה ג'"}],
  courses: [
    // --- שנה א' ---
    // סמסטר א'
    { code: "6150", name: "מבוא למדעי המחשב", year: 1, semester: "א", credits: 5, type: "חובה", status: "exempt", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6151", name: "מתמטיקה בדידה", year: 1, semester: "א", credits: 3.5, type: "חובה", status: "exempt", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6153", name: "מבוא למערכות מידע ויישומי מחשב", year: 1, semester: "א", credits: 4, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "1027", name: "אנגלית רמת מתקדמים ב'", year: 1, semester: "א", credits: 2, type: "חובה", status: "completed", prereqCodes: [], coreqCodes: [], englishContent: false },

    // סמסטר ב' (כולל קורסי קיץ)
    { code: "6152", name: "חשבון אינפי 1", year: 1, semester: "ב", credits: 5, type: "חובה", status: "exempt", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6157", name: "מבני נתונים", year: 1, semester: "ב", credits: 5, type: "חובה", status: "exempt", prereqCodes: ["6150"], coreqCodes: [], englishContent: false },
    { code: "6159", name: "אפיון ניתוח ועיצוב מערכות מידע", year: 1, semester: "ב", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: ["6153"], coreqCodes: [], englishContent: false },
    { code: "6154", name: "היסטוריה ופילוסופיה של חישוב", year: 1, semester: "ב", credits: 2, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6156", name: "הסתברות", year: 1, semester: "ב", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6155", name: "אלגברה ליניארית 1", year: 1, semester: "ב", credits: 4, type: "חובה", status: "exempt", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6158", name: "מסדי נתונים", year: 1, semester: "ב", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: ["6150", "6151"], coreqCodes: [], englishContent: false },

    // --- שנה ב' ---
    // סמסטר א'
    { code: "6161", name: "מערכות מידע ניהוליות", year: 2, semester: "א", credits: 5, type: "חובה", status: "remaining", prereqCodes: ["6158", "6159"], coreqCodes: [], englishContent: false },
    { code: "6163", name: "סטטיסטיקה", year: 2, semester: "א", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: ["6156"], coreqCodes: [], englishContent: false },
    { code: "6162", name: "אלגוריתמים 1", year: 2, semester: "א", credits: 5, type: "חובה", status: "exempt", prereqCodes: ["6151", "6157"], coreqCodes: [], englishContent: false },
    { code: "6160", name: "אלגברה ליניארית 2", year: 2, semester: "א", credits: 4, type: "חובה", status: "exempt", prereqCodes: ["6155"], coreqCodes: [], englishContent: false },
    
    // סמסטר ב' (כולל קורסי קיץ)
    { code: "6164", name: "מבוא לתכנות מונחה עצמים", year: 2, semester: "ב", credits: 5, type: "חובה", status: "exempt", prereqCodes: ["6157"], coreqCodes: [], englishContent: false },
    { code: "6166", name: "בינה עסקית: מחסני נתונים", year: 2, semester: "ב", credits: 4.5, type: "חובה", status: "remaining", prereqCodes: ["6161"], coreqCodes: [], englishContent: false },
    { code: "6167", name: "מבוא לאופטימיזציה", year: 2, semester: "ב", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: ["6155"], coreqCodes: [], englishContent: false },
    { code: "6165", name: "יסודות הסייבר", year: 2, semester: "ב", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: ["6158"], coreqCodes: [], englishContent: false },
    { code: "6168", name: "תכנון וניהול מסדי נתונים NOSQL", year: 2, semester: "ב", credits: 4.5, type: "חובה", status: "remaining", prereqCodes: ["6158"], coreqCodes: [], englishContent: false },
    { code: "6503", name: "היבטים משפטיים במערכות מידע", year: 2, semester: "ב", credits: 3, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    
    // --- שנה ג' ---
    // שנתי
    { code: "6172", name: "סדנה לפרויקטים- פרויקט גמר", year: 3, semester: "שנתי", credits: 6, type: "חובה", status: "remaining", prereqCodes: ["6168"], coreqCodes: [], englishContent: false },
    // סמסטר א'
    { code: "6504", name: "מבוא למדע הנתונים וכריית נתונים", year: 3, semester: "א", credits: 4, type: "חובה", status: "remaining", prereqCodes: ["6160", "6163", "6166"], coreqCodes: [], englishContent: false },
    { code: "8057", name: "מבוא למשפט עסקי", year: 3, semester: "א", credits: 3, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6177", name: "מבוא לפיננסים למערכות מידע", year: 3, semester: "א", credits: 4, type: "חובה", status: "remaining", prereqCodes: ["6156"], coreqCodes: [], englishContent: false },
    { code: "5228", name: "מבוא לקניין רוחני", year: 3, semester: "א", credits: 2, type: "חובה", status: "remaining", prereqCodes: ["8057"], coreqCodes: [], englishContent: false },
    
    // סמסטר ב'
    { code: "8312", name: "יזמות עסקית", year: 3, semester: "ב", credits: 3, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6174", name: "מבוא למערכות מידע לוגיסטיות", year: 3, semester: "ב", credits: 3.5, type: "חובה", status: "remaining", prereqCodes: ["6161"], coreqCodes: [], englishContent: false },
    { code: "8226", name: "אסטרטגיה עסקית", year: 3, semester: "ב", credits: 3, type: "חובה", status: "remaining", prereqCodes: [], coreqCodes: [], englishContent: false },
    { code: "6176", name: "סמינריון למערכות מידע", year: 3, semester: "ב", credits: 2, type: "חובה", status: "remaining", prereqCodes: ["6161", "6163"], coreqCodes: [], englishContent: false },
    
    // --- קורסי בחירה (שנים ב'-ג') ---
    { code: "6202", name: "Intro to AI Applications", year: 2, semester: "א", credits: 3, type: "בחירה", status: "exempt", prereqCodes: ["6150"], coreqCodes: [], englishContent: true },
    { code: "6197", name: "עיבוד תמונה", year: 2, semester: "א", credits: 3, type: "בחירה", status: "exempt", prereqCodes: ["6162"], coreqCodes: [], englishContent: false },
    { code: "6182", name: "מבוא לבינה מלאכותית", year: 2, semester: "ב", credits: 3, type: "בחירה", status: "remaining", prereqCodes: ["6151", "6157"], coreqCodes: [], englishContent: false },
    { code: "6500", name: "מערכות מידע גאוגרפיות", year: 2, semester: "ב", credits: 3, type: "בחירה", status: "remaining", prereqCodes: ["6158"], coreqCodes: [], englishContent: false },
    { code: "6501", name: "ניהול פרויקטים", year: 3, semester: "א", credits: 3, type: "בחירה", status: "remaining", prereqCodes: ["6159"], coreqCodes: [], englishContent: false },
    { code: "6186", name: "למידה חישובית", year: 3, semester: "ב", credits: 3, type: "בחירה", status: "exempt", prereqCodes: ["6155", "6156", "6162"], coreqCodes: [], englishContent: true },
    { code: "6502", name: "פיתוח Web", year: 3, semester: "ב", credits: 3, type: "בחירה", status: "remaining", prereqCodes: ["6164"], coreqCodes: [], englishContent: false },
  ],
  settings: {
    englishContentRequired: 2,
    electiveCoursesRequired: 3,
  },
};

const initiallyExemptCourseCodes = new Set(
  curriculumMasterData.courses
    .filter(c => c.status === 'exempt')
    .map(c => c.code)
);

const statusMap: Record<CourseStatus, { label: string, color: string, gradient: string, icon: string }> = {
  completed: { label: "הושלם", color: "var(--status-completed)", gradient: "var(--status-completed)", icon: "✓" },
  scheduled: { label: "רשום", color: "var(--status-scheduled)", gradient: "var(--status-scheduled)", icon: "📅" },
  exempt: { label: "פטור", color: "var(--status-exempt)", gradient: "var(--status-exempt)", icon: "⭐" },
  remaining: { label: "נותר", color: "var(--status-remaining)", gradient: "var(--status-remaining)", icon: "○" }
};

const calculateSummary = (curriculum: Curriculum) => {
    const completedCredits = curriculum.courses.filter(c => c.status === 'completed' || c.status === 'exempt').reduce((sum, c) => sum + c.credits, 0);
    const completedElective = curriculum.courses.filter(c => c.type === 'בחירה' && (c.status === 'completed' || c.status === 'exempt')).length;
    const completedEnglish = curriculum.courses.filter(c => c.englishContent && (c.status === 'completed' || c.status === 'exempt')).length;
    const totalRequiredCredits = 122;

    return {
        totalCredits: totalRequiredCredits,
        completedCredits,
        progress: totalRequiredCredits > 0 ? Math.round((completedCredits / totalRequiredCredits) * 100) : 0,
        completedElective,
        totalElective: curriculum.settings.electiveCoursesRequired,
        completedEnglish,
        totalEnglish: curriculum.settings.englishContentRequired
    };
};

// --- CONTEXT & PROVIDER ---
const CurriculumContext = createContext<CurriculumContextType | null>(null);

const LOCAL_STORAGE_KEY = 'degreeProgressApp';

const getInitialState = () => {
    try {
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.curriculum && parsed.progressHistory && parsed.eventLog) {
                return { ...parsed, toasts: [] };
            }
        }
    } catch (e) {
        console.error("Failed to parse state from localStorage", e);
    }
    const initialSummary = calculateSummary(curriculumMasterData);
    const initialProgress = {
        timestamp: Date.now(),
        completedCredits: initialSummary.completedCredits,
        completedElective: initialSummary.completedElective,
        completedEnglish: initialSummary.completedEnglish,
    };
    return { curriculum: curriculumMasterData, progressHistory: [initialProgress], eventLog: [], toasts: [] };
};


const CurriculumProvider = ({ children }: { children: React.ReactNode }) => {
    const [initialState] = useState(getInitialState);
    const [curriculum, setCurriculum] = useState<Curriculum>(initialState.curriculum);
    const [progressHistory, setProgressHistory] = useState<ProgressHistoryEntry[]>(initialState.progressHistory);
    const [eventLog, setEventLog] = useState<EventLogEntry[]>(initialState.eventLog);
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem('darkMode');
            return saved ? JSON.parse(saved) : false;
        } catch (e) {
            return false;
        }
    });
    
    useEffect(() => {
        const dataToSave = { curriculum, progressHistory, eventLog };
        try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(dataToSave));
        } catch (e) {
            console.error("Failed to save state to localStorage", e);
        }
    }, [curriculum, progressHistory, eventLog]);

    useEffect(() => {
        try {
            localStorage.setItem('darkMode', JSON.stringify(isDarkMode));
        } catch (e) {
            console.error("Failed to save dark mode preference", e);
        }
        
        // Update CSS custom properties based on dark mode
        const root = document.documentElement;
        if (isDarkMode) {
            root.style.setProperty('--background-primary', '#1c1c1e');
            root.style.setProperty('--background-secondary', '#2c2c2e');
            root.style.setProperty('--background-tertiary', '#3a3a3c');
            root.style.setProperty('--glass-background', 'rgba(44, 44, 46, 0.9)');
            root.style.setProperty('--glass-border', 'rgba(255, 255, 255, 0.1)');
            root.style.setProperty('--text-primary', '#ffffff');
            root.style.setProperty('--text-secondary', '#aeaeb2');
            root.style.setProperty('--text-on-glass', '#ffffff');
            root.style.setProperty('--text-tertiary', '#8e8e93');
        } else {
            root.style.setProperty('--background-primary', '#f8f9fa');
            root.style.setProperty('--background-secondary', '#f1f3f4');
            root.style.setProperty('--background-tertiary', '#ffffff');
            root.style.setProperty('--glass-background', 'rgba(255, 255, 255, 0.85)');
            root.style.setProperty('--glass-border', 'rgba(0, 0, 0, 0.08)');
            root.style.setProperty('--text-primary', '#2c2c2e');
            root.style.setProperty('--text-secondary', '#8e8e93');
            root.style.setProperty('--text-on-glass', '#2c2c2e');
            root.style.setProperty('--text-tertiary', '#aeaeb2');
        }
    }, [isDarkMode]);

    const addToast = (message: string, type: 'info' | 'success' = 'info') => {
        setToasts(prev => [...prev, { id: Date.now(), message, type }]);
    };

    const removeToast = (id: number) => {
        setToasts(prev => prev.filter(toast => toast.id !== id));
    };

    const toggleDarkMode = () => {
        setIsDarkMode(prev => !prev);
    };
    
    const getMissingPrerequisites = (course: Course, currentCurriculum: Curriculum): string[] => {
        if (!course.prereqCodes || course.prereqCodes.length === 0) return [];
        return course.prereqCodes.map(code => {
            const prereq = currentCurriculum.courses.find(c => c.code === code);
            if (!prereq || (prereq.status !== 'completed' && prereq.status !== 'exempt')) {
                return prereq ? prereq.name : `קורס ${code}`;
            }
            return null;
        }).filter((name): name is string => name !== null);
    };

    const handleStatusChange = (courseCode: string, newStatus: CourseStatus) => {
        if (initiallyExemptCourseCodes.has(courseCode)) {
            return; // Do not allow changing status for initially exempt courses
        }
        
        const courseToUpdate = curriculum.courses.find(c => c.code === courseCode);
        if (!courseToUpdate || courseToUpdate.status === newStatus) return;

        const fromStatus = courseToUpdate.status;
        
        // Check for newly unlocked courses
        if (newStatus === 'completed' || newStatus === 'exempt') {
            const newlyUnlockedCourses = curriculum.courses.filter(course => {
                if (course.status !== 'remaining') return false;
                
                const oldMissing = getMissingPrerequisites(course, curriculum);
                const updatedTempCourses = curriculum.courses.map(c => c.code === courseCode ? { ...c, status: newStatus } : c);
                const newMissing = getMissingPrerequisites(course, { ...curriculum, courses: updatedTempCourses });
                
                return oldMissing.length > 0 && newMissing.length === 0;
            });
            
            newlyUnlockedCourses.forEach(c => {
                 addToast(`🎉 הקורס "${c.name}" זמין כעת לרישום!`, 'success');
            });
        }


        const updatedCourses = curriculum.courses.map(course =>
            course.code === courseCode ? { ...course, status: newStatus } : course
        );
        const updatedCurriculum = { ...curriculum, courses: updatedCourses };
        const newSummary = calculateSummary(updatedCurriculum);

        const newHistoryEntry: ProgressHistoryEntry = {
            timestamp: Date.now(),
            completedCredits: newSummary.completedCredits,
            completedElective: newSummary.completedElective,
            completedEnglish: newSummary.completedEnglish,
        };

        const newEvent: EventLogEntry = {
            timestamp: Date.now(),
            courseCode: courseToUpdate.code,
            courseName: courseToUpdate.name,
            fromStatus: fromStatus,
            toStatus: newStatus,
        };

        setCurriculum(updatedCurriculum);
        setProgressHistory(prev => [...prev, newHistoryEntry]);
        setEventLog(prev => [newEvent, ...prev]);
    };

    const updateEvent = (originalTimestamp: number, courseCode: string, updatedData: Omit<EventLogEntry, 'courseCode' | 'courseName'>) => {
        setEventLog(prevLog => {
            const newLog = prevLog.map(event => {
                if (event.timestamp === originalTimestamp && event.courseCode === courseCode) {
                    return { ...event, ...updatedData };
                }
                return event;
            });
            newLog.sort((a, b) => b.timestamp - a.timestamp);
            return newLog;
        });
    };

    const deleteEvent = (timestamp: number, courseCode: string) => {
        if (window.confirm('האם אתה בטוח שברצונך למחוק רשומת שינוי זו? הפעולה אינה משפיעה על סטטוס הקורס הנוכחי.')) {
            setEventLog(prevLog => prevLog.filter(event => 
                !(event.timestamp === timestamp && event.courseCode === courseCode)
            ));
        }
    };

    const summary = useMemo(() => calculateSummary(curriculum), [curriculum]);

    const value = {
        curriculum,
        summary,
        progressHistory,
        eventLog,
        toasts,
        isDarkMode,
        handleStatusChange,
        getMissingPrerequisites: (course: Course) => getMissingPrerequisites(course, curriculum),
        updateEvent,
        deleteEvent,
        removeToast,
        toggleDarkMode,
    };

    return <CurriculumContext.Provider value={value}>{children}</CurriculumContext.Provider>;
};

const useCurriculum = () => {
    const context = useContext(CurriculumContext);
    if (!context) {
        throw new Error('useCurriculum must be used within a CurriculumProvider');
    }
    return context;
};

// --- ANALYTICS DASHBOARD COMPONENT ---

const AnalyticsDashboard = () => {
    const { curriculum, summary, progressHistory } = useCurriculum();
    
    // Calculate advanced metrics
    const calculateMetrics = () => {
        const totalCourses = curriculum.courses.length;
        const completedCourses = curriculum.courses.filter(c => c.status === 'completed' || c.status === 'exempt').length;
        const remainingCourses = totalCourses - completedCourses;
        
        // Calculate completion rate by year
        const yearStats = Array.from({length: 4}, (_, i) => {
            const year = i + 1;
            const yearCourses = curriculum.courses.filter(c => c.year === year);
            const yearCompleted = yearCourses.filter(c => c.status === 'completed' || c.status === 'exempt').length;
            return {
                year,
                total: yearCourses.length,
                completed: yearCompleted,
                percentage: yearCourses.length > 0 ? Math.round((yearCompleted / yearCourses.length) * 100) : 0
            };
        });
        
        // Calculate velocity (courses per month)
        let velocity = 0;
        if (progressHistory.length >= 2) {
            const firstEntry = progressHistory[0];
            const lastEntry = progressHistory[progressHistory.length - 1];
            const monthsDiff = Math.max(1, (lastEntry.timestamp - firstEntry.timestamp) / (1000 * 60 * 60 * 24 * 30));
            const coursesCompleted = lastEntry.completedCredits - firstEntry.completedCredits;
            velocity = Math.round((coursesCompleted / monthsDiff) * 10) / 10; // Round to 1 decimal
        }
        
        // Estimate time to completion
        let estimatedMonthsToComplete = 0;
        if (velocity > 0) {
            const remainingCredits = summary.totalCredits - summary.completedCredits;
            estimatedMonthsToComplete = Math.ceil(remainingCredits / velocity);
        }
        
        // Calculate stress level (courses per semester)
        const currentLoad = curriculum.courses.filter(c => c.status === 'scheduled').length;
        const stressLevel = currentLoad > 6 ? 'גבוה' : currentLoad > 4 ? 'בינוני' : 'נמוך';
        const stressColor = currentLoad > 6 ? '#ff3b30' : currentLoad > 4 ? '#ff8800' : '#28cd41';
        
        return {
            totalCourses,
            completedCourses,
            remainingCourses,
            yearStats,
            velocity,
            estimatedMonthsToComplete,
            currentLoad,
            stressLevel,
            stressColor
        };
    };
    
    const metrics = calculateMetrics();
    
    return (
        <motion.section 
            style={styles.analyticsSection}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
        >
            <h2 style={styles.sectionTitle}>אנליטיקה מתקדמת</h2>
            
            <div style={styles.analyticsGrid}>
                {/* Key Metrics */}
                <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>מדדי ביצועים</h3>
                    <div style={styles.metricsGrid}>
                        <div style={styles.metricItem}>
                            <div style={styles.metricValue}>{metrics.velocity}</div>
                            <div style={styles.metricLabel}>נק״ז לחודש</div>
                        </div>
                        <div style={styles.metricItem}>
                            <div style={styles.metricValue}>{metrics.estimatedMonthsToComplete || '?'}</div>
                            <div style={styles.metricLabel}>חודשים לסיום</div>
                        </div>
                        <div style={styles.metricItem}>
                            <div style={{...styles.metricValue, color: metrics.stressColor}}>{metrics.currentLoad}</div>
                            <div style={styles.metricLabel}>עומס נוכחי</div>
                        </div>
                    </div>
                </div>
                
                {/* Year Progress */}
                <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>התקדמות לפי שנים</h3>
                    <div style={styles.yearProgressGrid}>
                        {metrics.yearStats.map(year => (
                            <div key={year.year} style={styles.yearProgressItem}>
                                <div style={styles.yearLabel}>שנה {year.year}</div>
                                <div style={styles.yearProgressBar}>
                                    <div 
                                        style={{
                                            ...styles.yearProgressFill,
                                            width: `${year.percentage}%`,
                                            backgroundColor: year.percentage === 100 ? '#28cd41' : '#0066cc'
                                        }}
                                    />
                                </div>
                                <div style={styles.yearProgressText}>
                                    {year.completed}/{year.total} ({year.percentage}%)
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                
                {/* Recommendations */}
                <div style={styles.analyticsCard}>
                    <h3 style={styles.cardTitle}>המלצות</h3>
                    <div style={styles.recommendationsList}>
                        {metrics.stressLevel === 'גבוה' && (
                            <div style={styles.recommendation}>
                                <span style={styles.recommendationIcon}>⚠️</span>
                                <span>עומס גבוה - שקול לדחות חלק מהקורסים</span>
                            </div>
                        )}
                        {metrics.velocity < 3 && progressHistory.length > 2 && (
                            <div style={styles.recommendation}>
                                <span style={styles.recommendationIcon}>📈</span>
                                <span>קצב לימודים איטי - שקול להגביר את הקצב</span>
                            </div>
                        )}
                        {metrics.yearStats.some(y => y.year <= 2 && y.percentage < 80) && (
                            <div style={styles.recommendation}>
                                <span style={styles.recommendationIcon}>🎯</span>
                                <span>השלם קורסי יסוד קודם למעבר לשנים מתקדמות</span>
                            </div>
                        )}
                        {metrics.estimatedMonthsToComplete > 0 && metrics.estimatedMonthsToComplete <= 6 && (
                            <div style={styles.recommendation}>
                                <span style={styles.recommendationIcon}>🎉</span>
                                <span>כמעט סיימת! עוד {metrics.estimatedMonthsToComplete} חודשים</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </motion.section>
    );
};

// --- PREREQUISITES GRAPH COMPONENT ---

const PrerequisitesGraph = () => {
    const { curriculum } = useCurriculum();
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const drawGraph = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        const courses = curriculum.courses;
        const nodes: { [key: string]: { x: number; y: number; course: Course } } = {};
        
        // Position courses by year and semester
        const padding = 60;
        const nodeRadius = 25;
        const yearSpacing = 200;
        const semesterSpacing = 150;
        
        // Create nodes positioned by year/semester
        courses.forEach((course, index) => {
            const yearIndex = course.year - 1;
            const semesterIndex = course.semester === 'א' ? 0 : course.semester === 'ב' ? 1 : 0.5;
            
            const coursesInSemester = courses.filter(c => c.year === course.year && c.semester === course.semester);
            const courseIndexInSemester = coursesInSemester.findIndex(c => c.code === course.code);
            
            nodes[course.code] = {
                x: padding + yearIndex * yearSpacing + (semesterIndex * 100),
                y: padding + courseIndexInSemester * 70 + Math.random() * 20,
                course
            };
        });
        
        // Draw connections (prerequisites)
        ctx.strokeStyle = 'rgba(107, 114, 126, 0.4)';
        ctx.lineWidth = 2;
        
        courses.forEach(course => {
            if (course.prereqCodes.length > 0) {
                const targetNode = nodes[course.code];
                
                course.prereqCodes.forEach(prereqCode => {
                    const sourceNode = nodes[prereqCode];
                    if (sourceNode && targetNode) {
                        // Draw arrow
                        ctx.beginPath();
                        ctx.moveTo(sourceNode.x + nodeRadius, sourceNode.y);
                        ctx.lineTo(targetNode.x - nodeRadius, targetNode.y);
                        ctx.stroke();
                        
                        // Draw arrowhead
                        const angle = Math.atan2(targetNode.y - sourceNode.y, targetNode.x - sourceNode.x);
                        const arrowLength = 10;
                        ctx.beginPath();
                        ctx.moveTo(targetNode.x - nodeRadius, targetNode.y);
                        ctx.lineTo(
                            targetNode.x - nodeRadius - arrowLength * Math.cos(angle - Math.PI / 6),
                            targetNode.y - arrowLength * Math.sin(angle - Math.PI / 6)
                        );
                        ctx.moveTo(targetNode.x - nodeRadius, targetNode.y);
                        ctx.lineTo(
                            targetNode.x - nodeRadius - arrowLength * Math.cos(angle + Math.PI / 6),
                            targetNode.y - arrowLength * Math.sin(angle + Math.PI / 6)
                        );
                        ctx.stroke();
                    }
                });
            }
        });
        
        // Draw nodes
        Object.values(nodes).forEach(({ x, y, course }) => {
            const statusInfo = statusMap[course.status];
            
            // Get computed color values
            const colors = {
                completed: '#0066cc',
                scheduled: '#004499', 
                exempt: '#ff8800',
                remaining: '#666666'
            };
            
            // Node circle
            ctx.fillStyle = colors[course.status];
            ctx.beginPath();
            ctx.arc(x, y, nodeRadius, 0, 2 * Math.PI);
            ctx.fill();
            
            // Node border
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
            ctx.lineWidth = 2;
            ctx.stroke();
            
            // Course code text
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(course.code, x, y - 3);
            
            // Status icon
            ctx.font = '12px sans-serif';
            ctx.fillText(statusInfo.icon, x, y + 8);
        });
    };

    useEffect(() => {
        drawGraph();
    }, [curriculum]);

    return (
        <motion.section 
            style={styles.graphSection}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
        >
            <h2 style={styles.sectionTitle}>מפת דרישות קדם</h2>
            <div style={styles.graphContainer}>
                <canvas
                    ref={canvasRef}
                    width={800}
                    height={500}
                    style={styles.graphCanvas}
                />
                <div style={styles.graphLegend}>
                    {Object.entries(statusMap).map(([key, { label, color, icon }]) => (
                        <div key={key} style={styles.legendItem}>
                            <div style={{...styles.legendColor, backgroundColor: color}}>{icon}</div>
                            <span style={styles.legendLabel}>{label}</span>
                        </div>
                    ))}
                </div>
            </div>
        </motion.section>
    );
};

// --- UI COMPONENTS ---

const RadialProgressBar = ({ value, label, size = 140 }: { value: number, label: string, size?: number }) => {
    const strokeWidth = 12;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (value / 100) * circumference;

    return (
        <div style={styles.radialProgressContainer}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
                <defs>
                    <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#3b82f6" />
                        <stop offset="50%" stopColor="#8b5cf6" />
                        <stop offset="100%" stopColor="#06b6d4" />
                        <animate attributeName="x1" values="0%;100%;0%" dur="4s" repeatCount="indefinite" />
                        <animate attributeName="y1" values="0%;100%;0%" dur="4s" repeatCount="indefinite" />
                    </linearGradient>
                    <filter id="glow">
                        <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                        <feMerge> 
                            <feMergeNode in="coloredBlur"/>
                            <feMergeNode in="SourceGraphic"/>
                        </feMerge>
                    </filter>
                </defs>
                
                {/* Background glow circle */}
                <circle 
                    style={{...styles.radialProgressTrack, opacity: 0.3}} 
                    strokeWidth={strokeWidth + 4} 
                    r={radius} 
                    cx={size / 2} 
                    cy={size / 2}
                    filter="url(#glow)"
                />
                
                {/* Main track */}
                <circle 
                    style={styles.radialProgressTrack} 
                    strokeWidth={strokeWidth} 
                    r={radius} 
                    cx={size / 2} 
                    cy={size / 2}
                />
                
                {/* Animated progress fill */}
                <motion.circle
                    style={{...styles.radialProgressFill, strokeDasharray: `${circumference} ${circumference}`}}
                    strokeWidth={strokeWidth}
                    r={radius}
                    cx={size / 2}
                    cy={size / 2}
                    stroke="url(#progressGradient)"
                    filter="url(#glow)"
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ duration: 2, ease: [0.16, 1, 0.3, 1], delay: 0.5 }}
                />
            </svg>
            
            {/* Animated text */}
            <motion.div 
                style={styles.radialProgressText}
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.8, delay: 1 }}
            >
                <motion.span 
                    style={styles.radialProgressValue}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 1, delay: 1.5 }}
                >
                    {value}<small style={{ fontSize: '0.6em', opacity: 0.8 }}>%</small>
                </motion.span>
                <motion.span 
                    style={styles.radialProgressLabel}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 2 }}
                >
                    {label}
                </motion.span>
            </motion.div>
        </div>
    );
};

const StatCard = ({ label, value }: { label: string, value: string }) => (
    <motion.div 
        style={styles.statCard}
        initial={{ opacity: 0, y: 20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ 
            duration: 0.6, 
            type: "spring", 
            stiffness: 100,
            delay: Math.random() * 0.2 // Random stagger effect
        }}
        whileHover={{ 
            scale: 1.05, 
            y: -5,
            boxShadow: 'var(--shadow-large)',
            transition: { duration: 0.2 }
        }}
        whileTap={{ scale: 0.95 }}
    >
        <motion.span 
            style={styles.statValue}
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.3 }}
        >
            {value}
        </motion.span>
        <motion.span 
            style={styles.statLabel}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
        >
            {label}
        </motion.span>
    </motion.div>
);

const DashboardHeader = ({ onExport, isExporting }: { onExport: () => void, isExporting: boolean }) => {
    const { summary, curriculum, isDarkMode, toggleDarkMode } = useCurriculum();

    return (
        <header style={styles.header}>
            <div style={styles.headerContent}>
                <motion.div 
                    style={styles.headerTitle}
                    initial={{ opacity: 0, x: -50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.8, type: "spring", stiffness: 80 }}
                >
                    <motion.h1 
                        style={styles.mainTitle}
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.2 }}
                    >
                        {curriculum.title}
                    </motion.h1>
                    <motion.p 
                        style={styles.subtitle}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.4 }}
                    >
                        לוח בקרה אקדמי • Dashboard
                    </motion.p>
                </motion.div>
                <div style={styles.headerStats}>
                     <RadialProgressBar label="התקדמות לתואר" value={summary.progress} />
                     <div style={styles.statsGrid}>
                        <StatCard label="נקודות זכות" value={`${summary.completedCredits} / ${summary.totalCredits}`} />
                        <StatCard label="קורסי בחירה" value={`${summary.completedElective} / ${summary.totalElective}`} />
                        <StatCard label="תוכן באנגלית" value={`${summary.completedEnglish} / ${summary.totalEnglish}`} />
                    </div>
                     <motion.button 
                        onClick={onExport} 
                        disabled={isExporting} 
                        style={styles.exportButton} 
                        aria-label="Export to PDF"
                        whileHover={{ 
                            scale: 1.1, 
                            rotate: isExporting ? 360 : 0,
                            boxShadow: 'var(--shadow-medium)',
                            background: 'rgba(255, 255, 255, 0.3)'
                        }}
                        whileTap={{ scale: 0.9 }}
                        animate={isExporting ? { rotate: 360 } : { rotate: 0 }}
                        transition={{ 
                            duration: isExporting ? 2 : 0.3, 
                            repeat: isExporting ? Infinity : 0,
                            ease: "linear"
                        }}
                     >
                        {isExporting ? (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                style={{ fontSize: '0.8rem', fontWeight: 'var(--font-weight-medium)' }}
                            >
                                מייצא...
                            </motion.div>
                        ) : (
                            <motion.svg 
                                xmlns="http://www.w3.org/2000/svg" 
                                width="18" 
                                height="18" 
                                fill="currentColor" 
                                viewBox="0 0 16 16"
                                whileHover={{ y: -1 }}
                                transition={{ duration: 0.2 }}
                            >
                                <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5"/>
                                <path d="M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708z"/>
                            </motion.svg>
                        )}
                     </motion.button>
                     
                     {/* Dark Mode Toggle */}
                     <motion.button
                        onClick={toggleDarkMode}
                        style={styles.darkModeToggle}
                        aria-label={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
                        whileHover={{ 
                            scale: 1.1,
                            backgroundColor: 'rgba(255, 255, 255, 0.3)',
                            transition: { duration: 0.2 }
                        }}
                        whileTap={{ scale: 0.9 }}
                        animate={{ rotate: isDarkMode ? 180 : 0 }}
                        transition={{ duration: 0.5, type: "spring", stiffness: 200 }}
                     >
                        {isDarkMode ? (
                            // Sun icon for light mode
                            <motion.svg 
                                width="20" 
                                height="20" 
                                viewBox="0 0 24 24" 
                                fill="none" 
                                stroke="currentColor" 
                                strokeWidth="2"
                                initial={{ opacity: 0, rotate: -180 }}
                                animate={{ opacity: 1, rotate: 0 }}
                                transition={{ duration: 0.3 }}
                            >
                                <circle cx="12" cy="12" r="5"/>
                                <path d="m12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
                            </motion.svg>
                        ) : (
                            // Moon icon for dark mode
                            <motion.svg 
                                width="20" 
                                height="20" 
                                viewBox="0 0 24 24" 
                                fill="none" 
                                stroke="currentColor" 
                                strokeWidth="2"
                                initial={{ opacity: 0, rotate: 180 }}
                                animate={{ opacity: 1, rotate: 0 }}
                                transition={{ duration: 0.3 }}
                            >
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
                            </motion.svg>
                        )}
                     </motion.button>
                </div>
            </div>
        </header>
    );
};

const CourseCard = ({ course }: { course: Course }) => {
    const { handleStatusChange, getMissingPrerequisites } = useCurriculum();
    const missingPrerequisites = getMissingPrerequisites(course);
    const currentStatusInfo = statusMap[course.status];
    const canRegister = missingPrerequisites.length === 0;
    const isLockedExempt = initiallyExemptCourseCodes.has(course.code);

    return (
        <motion.div
            style={styles.courseCard}
            variants={{ 
                hidden: { opacity: 0, y: 20, scale: 0.95 }, 
                visible: { opacity: 1, y: 0, scale: 1 } 
            }}
            whileHover={{ 
                y: -8, 
                scale: 1.02,
                boxShadow: 'var(--shadow-large)',
                transition: { type: "spring", stiffness: 300, damping: 20 }
            }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.4, type: "spring", stiffness: 100 }}
        >
            <div style={{...styles.statusIndicator, background: currentStatusInfo.gradient}} />
            <div style={styles.courseCardContent}>
                <div style={styles.courseCardHeader}>
                    <h4 style={styles.courseName}>{course.name}</h4>
                    <span style={styles.courseCredits}>{course.credits} נ"ז</span>
                </div>
                <p style={styles.courseType}>{course.type}{course.englishContent ? ' (אנגלית)' : ''}</p>
                
                {!canRegister && (course.status === 'remaining' || course.status === 'scheduled') && (
                    <div style={styles.prereqWarning}>
                        <strong>דרישות קדם חסרות:</strong> {missingPrerequisites.join(', ')}
                    </div>
                )}
                
                <div style={styles.statusSelectorContainer}>
                     {isLockedExempt ? (
                        <div style={styles.lockedStatusContainer} title="קורס פטור מקורי ואינו ניתן לשינוי">
                           <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16" style={{ color: 'var(--text-secondary-color)' }}>
                               <path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2m3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2"/>
                           </svg>
                           <span style={{...styles.lockedStatusText, color: currentStatusInfo.color}}>
                               {currentStatusInfo.label}
                           </span>
                        </div>
                     ) : (
                         <select 
                            value={course.status} 
                            onChange={(e) => handleStatusChange(course.code, e.target.value as CourseStatus)}
                            style={{...styles.statusSelector, borderColor: currentStatusInfo.color}}
                            aria-label={`Status for ${course.name}`}
                         >
                            {Object.entries(statusMap).map(([statusKey, statusInfo]) => (
                                <option key={statusKey} value={statusKey}>{statusInfo.icon} {statusInfo.label}</option>
                            ))}
                         </select>
                     )}
                </div>
            </div>
        </motion.div>
    );
};

const ProgressChart = () => {
    const { progressHistory, summary } = useCurriculum();
    const chartRef = useRef<HTMLCanvasElement>(null);
    const chartInstance = useRef<Chart | null>(null);

    // Calculate projected completion date
    const calculateProjectedCompletion = () => {
        if (progressHistory.length < 2) return null;
        
        const recentHistory = progressHistory.slice(-3);
        const avgCreditsPerPeriod = recentHistory.reduce((acc, entry, i) => {
            if (i === 0) return acc;
            return acc + (entry.completedCredits - recentHistory[i-1].completedCredits);
        }, 0) / Math.max(1, recentHistory.length - 1);
        
        const remainingCredits = summary.totalCredits - summary.completedCredits;
        const periodsToComplete = Math.ceil(remainingCredits / Math.max(1, avgCreditsPerPeriod));
        
        const lastEntry = progressHistory[progressHistory.length - 1];
        const projectedDate = new Date(lastEntry.timestamp + (periodsToComplete * 90 * 24 * 60 * 60 * 1000)); // Assuming 90 days per period
        
        return projectedDate;
    };

    useEffect(() => {
        if (chartRef.current && progressHistory.length > 1) {
            if (chartInstance.current) {
                chartInstance.current.destroy();
            }

            const ctx = chartRef.current.getContext('2d');
            if (ctx) {
                const projectedDate = calculateProjectedCompletion();
                const chartData = {
                    labels: progressHistory.map(entry => entry.timestamp),
                    datasets: [
                        { 
                            label: 'נקודות זכות', 
                            data: progressHistory.map(entry => entry.completedCredits), 
                            borderColor: '#0066cc', 
                            backgroundColor: 'rgba(0, 102, 204, 0.1)', 
                            tension: 0.4, 
                            fill: true,
                            pointRadius: 4,
                            pointHoverRadius: 6
                        },
                        { 
                            label: 'קורסי בחירה', 
                            data: progressHistory.map(entry => entry.completedElective), 
                            borderColor: '#ff8800', 
                            backgroundColor: 'rgba(255, 136, 0, 0.1)', 
                            tension: 0.4, 
                            fill: true,
                            pointRadius: 4,
                            pointHoverRadius: 6
                        },
                        { 
                            label: 'קורסי אנגלית', 
                            data: progressHistory.map(entry => entry.completedEnglish), 
                            borderColor: '#004499', 
                            backgroundColor: 'rgba(0, 68, 153, 0.1)', 
                            tension: 0.4, 
                            fill: true,
                            pointRadius: 4,
                            pointHoverRadius: 6
                        },
                    ],
                };

                // Add projection line if available
                if (projectedDate) {
                    chartData.datasets.push({
                        label: 'תחזית השלמה',
                        data: [
                            { x: progressHistory[progressHistory.length - 1].timestamp, y: summary.completedCredits },
                            { x: projectedDate.getTime(), y: summary.totalCredits }
                        ],
                        borderColor: 'rgba(102, 102, 102, 0.5)',
                        backgroundColor: 'transparent',
                        borderDash: [5, 5],
                        tension: 0,
                        fill: false,
                        pointRadius: 0
                    });
                }

                chartInstance.current = new Chart(ctx, {
                    type: 'line',
                    data: chartData,
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: {
                            intersect: false,
                            mode: 'index'
                        },
                        plugins: { 
                            legend: { 
                                labels: { 
                                    color: 'var(--text-secondary)', 
                                    font: { family: '-apple-system, BlinkMacSystemFont, sans-serif' },
                                    usePointStyle: true
                                } 
                            },
                            tooltip: {
                                backgroundColor: 'rgba(0, 0, 0, 0.8)',
                                titleColor: 'white',
                                bodyColor: 'white',
                                borderColor: 'var(--glass-border)',
                                borderWidth: 1
                            }
                        },
                        scales: {
                            x: { 
                                type: 'time', 
                                time: { 
                                    unit: 'day',
                                    displayFormats: {
                                        day: 'MMM dd'
                                    }
                                }, 
                                ticks: { color: 'var(--text-secondary)' }, 
                                grid: { color: 'rgba(0, 0, 0, 0.05)' } 
                            },
                            y: { 
                                beginAtZero: true, 
                                ticks: { color: 'var(--text-secondary)' }, 
                                grid: { color: 'rgba(0, 0, 0, 0.05)' },
                                max: summary.totalCredits + 5
                            },
                        },
                    },
                });
            }
        }
    }, [progressHistory, summary]);

    const projectedDate = calculateProjectedCompletion();

    return (
        <motion.section 
            style={styles.chartSection} 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
        >
            <div style={styles.chartHeader}>
                <h2 style={styles.sectionTitle}>התקדמות לאורך זמן</h2>
                {projectedDate && (
                    <div style={styles.projectionInfo}>
                        <span style={styles.projectionLabel}>תחזית סיום:</span>
                        <span style={styles.projectionDate}>
                            {projectedDate.toLocaleDateString('he-IL', { 
                                year: 'numeric', 
                                month: 'long' 
                            })}
                        </span>
                    </div>
                )}
            </div>
            <div style={styles.chartContainer}>
                {progressHistory.length > 1 ? 
                    <canvas ref={chartRef} /> : 
                    <div style={styles.emptyChartState}>שנו סטטוס של קורס כדי לראות את הגרף</div>
                }
            </div>
        </motion.section>
    );
};

const EditEventModal = ({ event, onSave, onClose }: { event: EventLogEntry, onSave: (data: Omit<EventLogEntry, 'courseCode' | 'courseName'>) => void, onClose: () => void }) => {
    const [formData, setFormData] = useState({
        timestamp: event.timestamp,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
    });

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newTimestamp = new Date(e.target.value).getTime();
        setFormData(prev => ({ ...prev, timestamp: newTimestamp }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData);
        onClose();
    };
    
    const toDateTimeLocal = (ts: number) => {
      const d = new Date(ts);
      const tzOffset = d.getTimezoneOffset() * 60000;
      const localDate = new Date(d.getTime() - tzOffset);
      return localDate.toISOString().slice(0, 16);
    };

    return (
        <motion.div style={styles.modalOverlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.div style={styles.modalContent} initial={{ y: -50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -50, opacity: 0 }} onClick={e => e.stopPropagation()}>
                <h3 style={styles.modalTitle}>עריכת רשומת שינוי</h3>
                <p style={styles.modalSubtitle}>{event.courseName}</p>
                <form onSubmit={handleSubmit} style={styles.modalForm}>
                    <div style={styles.formGroup}>
                        <label htmlFor="timestamp">תאריך ושעה</label>
                        <input type="datetime-local" id="timestamp" name="timestamp" value={toDateTimeLocal(formData.timestamp)} onChange={handleDateChange} style={styles.formInput} />
                    </div>
                    <div style={styles.formGroup}>
                        <label htmlFor="fromStatus">מסטטוס</label>
                        <select id="fromStatus" name="fromStatus" value={formData.fromStatus} onChange={handleInputChange} style={styles.formInput}>
                            {Object.entries(statusMap).map(([key, {label, icon}]) => <option key={key} value={key}>{icon} {label}</option>)}
                        </select>
                    </div>
                    <div style={styles.formGroup}>
                        <label htmlFor="toStatus">לסטטוס</label>
                        <select id="toStatus" name="toStatus" value={formData.toStatus} onChange={handleInputChange} style={styles.formInput}>
                           {Object.entries(statusMap).map(([key, {label, icon}]) => <option key={key} value={key}>{icon} {label}</option>)}
                        </select>
                    </div>
                    <div style={styles.modalActions}>
                        <button type="button" onClick={onClose} style={{...styles.modalButton, ...styles.cancelButton}}>ביטול</button>
                        <button type="submit" style={{...styles.modalButton, ...styles.saveButton}}>שמירה</button>
                    </div>
                </form>
            </motion.div>
        </motion.div>
    );
};


const EventLog = () => {
    const { eventLog, updateEvent, deleteEvent } = useCurriculum();
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<EventLogEntry | null>(null);


    if (eventLog.length === 0) {
        return null;
    }

    const formatTimestamp = (ts: number) => {
        return new Date(ts).toLocaleString('he-IL', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };
    
    const handleEditClick = (event: EventLogEntry) => {
        setSelectedEvent(event);
        setIsEditModalOpen(true);
    };
    
    const handleSave = (updatedData: Omit<EventLogEntry, 'courseCode' | 'courseName'>) => {
        if(selectedEvent){
            updateEvent(selectedEvent.timestamp, selectedEvent.courseCode, updatedData);
        }
    };

    return (
        <>
        <motion.section 
            style={styles.eventLogSection}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
        >
            <h2 style={styles.sectionTitle}>היסטוריית שינויים</h2>
            <div style={styles.eventLogContainer}>
                <AnimatePresence>
                {eventLog.map((event, index) => (
                    <motion.div 
                        key={event.timestamp + event.courseCode} 
                        style={{...styles.eventLogItem, ...(index === eventLog.length - 1 ? { borderBottom: 'none'} : {})}}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20, transition: { duration: 0.2 } }}
                        transition={{ delay: index * 0.05 }}
                        whileHover="hover"
                    >
                        <div style={styles.eventLogHeader}>
                            <span style={styles.eventLogCourseName}>{event.courseName}</span>
                            <span style={styles.eventLogTimestamp}>{formatTimestamp(event.timestamp)}</span>
                        </div>
                        <p style={styles.eventLogChange}>
                            סטטוס שונה מ-
                            <span style={{...styles.statusTag, background: statusMap[event.fromStatus].gradient}}>
                                {statusMap[event.fromStatus].icon} {statusMap[event.fromStatus].label}
                            </span>
                            ל-
                            <span style={{...styles.statusTag, background: statusMap[event.toStatus].gradient}}>
                                {statusMap[event.toStatus].icon} {statusMap[event.toStatus].label}
                            </span>
                        </p>
                        <motion.div style={styles.eventLogActions} variants={{ hover: { opacity: 1, x: 0 }, initial: { opacity: 0, x: 10 } }} transition={{ duration: 0.2 }}>
                           <button onClick={() => handleEditClick(event)} style={styles.actionButton} aria-label={`Edit log for ${event.courseName}`}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M12.854.146a.5.5 0 0 0-.707 0L10.5 1.793 14.207 5.5l1.647-1.646a.5.5 0 0 0 0-.708zm.172 2.707-1.5 1.5-3.707-3.707 1.5-1.5zM11.5 6.5l-6.5 6.5v-3.5l6.5-6.5z"/></svg>
                           </button>
                           <button onClick={() => deleteEvent(event.timestamp, event.courseCode)} style={{...styles.actionButton, ...styles.deleteButton}} aria-label={`Delete log for ${event.courseName}`}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z"/><path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4zM2.5 3h11V2h-11z"/></svg>
                           </button>
                        </motion.div>
                    </motion.div>
                ))}
                </AnimatePresence>
            </div>
        </motion.section>
        <AnimatePresence>
            {isEditModalOpen && selectedEvent && (
                <EditEventModal
                    event={selectedEvent}
                    onSave={handleSave}
                    onClose={() => setIsEditModalOpen(false)}
                />
            )}
        </AnimatePresence>
        </>
    );
};

const ViewSelector = ({ years, activeView, onSelectView }: { years: {year: number, name: string}[], activeView: number | 'registered', onSelectView: (view: number | 'registered') => void}) => {
    return (
        <div style={styles.yearSelectorContainer}>
            {years.map(({year, name}) => (
                <motion.button 
                  key={year}
                  onClick={() => onSelectView(year)}
                  style={{...styles.yearSelectorButton, ...(activeView === year ? styles.yearSelectorButtonActive : {})}}
                  whileHover={{ 
                    scale: 1.05, 
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    transition: { duration: 0.2 }
                  }}
                  whileTap={{ scale: 0.95 }}
                  animate={activeView === year ? { scale: 1.02 } : { scale: 1 }}
                >
                    {name}
                </motion.button>
            ))}
            <div style={styles.separator}></div>
             <motion.button 
                  onClick={() => onSelectView('registered')}
                  style={{...styles.yearSelectorButton, ...(activeView === 'registered' ? styles.yearSelectorButtonActive : {})}}
                  whileHover={{ 
                    scale: 1.05, 
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    transition: { duration: 0.2 }
                  }}
                  whileTap={{ scale: 0.95 }}
                  animate={activeView === 'registered' ? { scale: 1.02 } : { scale: 1 }}
                >
                    קורסים רשומים
            </motion.button>
        </div>
    );
};

const CourseFilter = ({ onFilterChange }: { onFilterChange: (filters: {searchTerm: string, status: CourseStatus | 'all'}) => void }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [status, setStatus] = useState<CourseStatus | 'all'>('all');

    useEffect(() => {
        onFilterChange({ searchTerm, status });
    }, [searchTerm, status]);

    return (
        <div style={styles.filterContainer}>
            <input 
                type="text" 
                placeholder="חיפוש קורס..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={styles.filterInput}
            />
            <div style={styles.filterStatusButtons}>
                {/* FIX: Correctly apply active style for the "All" button. 
                    The default active style has white text, which is unreadable on the default panel background.
                    This overrides the text color to ensure visibility. */}
                <button onClick={() => setStatus('all')} style={status === 'all' ? { ...styles.filterButtonActive, color: 'var(--text-color)' } : styles.filterButton}>הכל</button>
                {Object.entries(statusMap).map(([key, {label, color, icon}]) => (
                    <button 
                        key={key} 
                        onClick={() => setStatus(key as CourseStatus)} 
                        style={status === key ? {...styles.filterButtonActive, '--active-color': color} as React.CSSProperties : styles.filterButton}
                    >
                        {icon} {label}
                    </button>
                ))}
            </div>
        </div>
    );
};

const Toast = ({ message, onDismiss }: { message: string, onDismiss: () => void}) => {
    useEffect(() => {
        const timer = setTimeout(onDismiss, 5000);
        return () => clearTimeout(timer);
    }, [onDismiss]);
    
    return (
        <motion.div
            style={styles.toast}
            layout
            initial={{ opacity: 0, y: 50, scale: 0.3 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.2 } }}
        >
           {message}
           <motion.button 
            onClick={onDismiss} 
            style={styles.toastCloseButton}
            whileHover={{ 
                scale: 1.1, 
                backgroundColor: 'rgba(255, 255, 255, 0.3)',
                transition: { duration: 0.2 }
            }}
            whileTap={{ scale: 0.9 }}
           >
            &times;
           </motion.button>
        </motion.div>
    );
};

const App = () => {
    const { curriculum, toasts, removeToast } = useCurriculum();
    const [activeView, setActiveView] = useState<number | 'registered'>(1);
    const [isExporting, setIsExporting] = useState(false);
    const [filters, setFilters] = useState({ searchTerm: '', status: 'all' as CourseStatus | 'all' });

    const filteredCourses = useMemo(() => {
        return curriculum.courses.filter(course => {
            const matchesSearch = course.name.toLowerCase().includes(filters.searchTerm.toLowerCase()) || course.code.includes(filters.searchTerm);
            const matchesStatus = filters.status === 'all' || course.status === filters.status;
            return matchesSearch && matchesStatus;
        });
    }, [curriculum.courses, filters]);


    const handleExportPDF = async () => {
        setIsExporting(true);
        const content = document.getElementById('export-container');
        if (content) {
            try {
                const canvas = await html2canvas(content, {
                    scale: 2, // Higher scale for better quality
                    useCORS: true,
                    onclone: (document) => {
                        // Hide interactive elements in the clone
                        document.querySelectorAll('button, select, input, .eventLogActions').forEach(el => {
                           (el as HTMLElement).style.visibility = 'hidden';
                        });
                    }
                });
                const imgData = canvas.toDataURL('image/png');
                const pdf = new jsPDF('p', 'mm', 'a4');
                const pdfWidth = pdf.internal.pageSize.getWidth();
                const pdfHeight = pdf.internal.pageSize.getHeight();
                const imgWidth = canvas.width;
                const imgHeight = canvas.height;
                const ratio = imgWidth / imgHeight;
                const widthInPdf = pdfWidth;
                const heightInPdf = widthInPdf / ratio;
                
                let heightLeft = heightInPdf;
                let position = 0;

                pdf.addImage(imgData, 'PNG', 0, position, widthInPdf, heightInPdf);
                heightLeft -= pdfHeight;

                while (heightLeft > 0) {
                    position = heightLeft - heightInPdf;
                    pdf.addPage();
                    pdf.addImage(imgData, 'PNG', 0, position, widthInPdf, heightInPdf);
                    heightLeft -= pdfHeight;
                }
                pdf.save('degree-progress.pdf');
            } catch (error) {
                console.error("Error exporting to PDF:", error);
            }
        }
        setIsExporting(false);
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
    };

    const renderYearView = (year: number) => {
        const coursesForYear = filteredCourses.filter(c => c.year === year);
        const semesterACourses = coursesForYear.filter(c => c.semester === 'א');
        const semesterBCourses = coursesForYear.filter(c => c.semester === 'ב');
        const annualCourses = coursesForYear.filter(c => c.semester === 'שנתי');

        const hasCourses = semesterACourses.length > 0 || semesterBCourses.length > 0 || annualCourses.length > 0;

        return (
            <>
                {annualCourses.length > 0 && (
                     <div>
                       <h3 style={styles.semesterTitle}>שנתי</h3>
                       <motion.div style={styles.coursesGridSingle} variants={containerVariants} initial="hidden" animate="visible">
                           {annualCourses.map(course => <CourseCard key={course.code} course={course} />)}
                       </motion.div>
                   </div>
                )}
                <div style={styles.semestersContainer}>
                    <div style={styles.semesterColumn}>
                        <h3 style={styles.semesterTitle}>סמסטר א'</h3>
                        <motion.div style={styles.coursesGrid} variants={containerVariants} initial="hidden" animate="visible">
                            {semesterACourses.map(course => <CourseCard key={course.code} course={course} />)}
                        </motion.div>
                    </div>
                    <div style={styles.semesterColumn}>
                        <h3 style={styles.semesterTitle}>סמסטר ב'</h3>
                        <motion.div style={styles.coursesGrid} variants={containerVariants} initial="hidden" animate="visible">
                            {semesterBCourses.map(course => <CourseCard key={course.code} course={course} />)}
                        </motion.div>
                    </div>
                </div>
                {!hasCourses && (
                     <div style={styles.emptyStateMessage}>
                         אין קורסים התואמים את הסינון הנוכחי.
                     </div>
                )}
            </>
        )
    };
    
    const renderRegisteredView = () => {
        const registeredCourses = filteredCourses.filter(c => c.status === 'scheduled');
        return (
            <div>
                <h3 style={styles.semesterTitle}>קורסים רשומים</h3>
                {registeredCourses.length > 0 ? (
                     <motion.div style={styles.coursesGridSingle} variants={containerVariants} initial="hidden" animate="visible">
                        {registeredCourses.map(course => <CourseCard key={course.code} course={course} />)}
                    </motion.div>
                ) : (
                    <div style={styles.emptyStateMessage}>
                        {filters.searchTerm || filters.status !== 'all'
                            ? "אין קורסים רשומים התואמים את הסינון הנוכחי."
                            : "אין קורסים רשומים כעת. שנה סטטוס של קורס ל\"רשום\" כדי לראות אותו כאן."
                        }
                    </div>
                )}
            </div>
        );
    }

    return (
        <div style={styles.appLayout}>
            <AnimatePresence>
                {isExporting && <motion.div style={styles.exportOverlay} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>מכין PDF...</motion.div>}
            </AnimatePresence>
            <DashboardHeader onExport={handleExportPDF} isExporting={isExporting}/>
            <main id="export-container" style={styles.mainContent}>
                <ViewSelector years={curriculum.years} activeView={activeView} onSelectView={setActiveView} />
                <CourseFilter onFilterChange={setFilters} />
                <AnimatePresence mode="wait">
                    <motion.div
                        key={String(activeView)}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ duration: 0.3 }}
                    >
                       {typeof activeView === 'number' ? renderYearView(activeView) : renderRegisteredView()}
                    </motion.div>
                </AnimatePresence>
                <ProgressChart />
                <AnalyticsDashboard />
                <PrerequisitesGraph />
                <EventLog />
            </main>
            <div style={styles.toastContainer}>
                <AnimatePresence>
                    {toasts.map(toast => (
                        <Toast key={toast.id} message={toast.message} onDismiss={() => removeToast(toast.id)} />
                    ))}
                </AnimatePresence>
            </div>
        </div>
    );
};

// --- STYLES ---
const styles: { [key: string]: React.CSSProperties } = {
    appLayout: { 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center',
        position: 'relative',
        minHeight: '100vh'
    },
    header: {
        width: '100%',
        background: 'var(--glass-background)',
        backdropFilter: 'var(--glass-backdrop)',
        WebkitBackdropFilter: 'var(--glass-backdrop)',
        borderBottom: '1px solid var(--glass-border)',
        padding: '1.5rem 2rem',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        boxShadow: 'var(--shadow-small)',
        transition: 'all var(--transition-medium)',
    },
    headerContent: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: '1400px', margin: '0 auto', flexWrap: 'wrap', gap: '1rem' },
    headerTitle: { 
        flexShrink: 0,
    },
    mainTitle: {
        fontSize: '2.2rem',
        fontWeight: 'var(--font-weight-bold)',
        color: 'var(--text-primary)',
        margin: 0,
        lineHeight: 1.1,
        letterSpacing: '-0.02em',
    },
    subtitle: { 
        fontSize: '1rem', 
        color: 'var(--text-secondary)', 
        marginTop: '0.25rem', 
        fontWeight: 'var(--font-weight-regular)',
        letterSpacing: '0.01em',
    },
    headerStats: { display: 'flex', alignItems: 'center', gap: '2rem' },
    statsGrid: { display: 'flex', gap: '1.5rem' },
    statCard: { 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center', 
        background: 'var(--background-secondary)',
        padding: '1.25rem 1.5rem', 
        borderRadius: 'var(--radius-medium)', 
        boxShadow: 'var(--shadow-small)',
        transition: 'all var(--transition-fast)',
        cursor: 'default',
        border: '1px solid transparent',
    },
    statValue: { 
        fontSize: '1.5rem', 
        fontWeight: 'var(--font-weight-semibold)', 
        color: 'var(--text-primary)',
    },
    statLabel: { 
        fontSize: '0.85rem', 
        color: 'var(--text-secondary)',
        fontWeight: 'var(--font-weight-medium)',
        marginTop: '0.25rem'
    },
    radialProgressContainer: { position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' },
    radialProgressTrack: { 
        fill: 'none', 
        stroke: 'rgba(0, 0, 0, 0.1)',
        strokeWidth: 8
    },
    radialProgressFill: { 
        fill: 'none', 
        strokeLinecap: 'round',
        filter: 'drop-shadow(0 0 8px rgba(102, 126, 234, 0.5))'
    },
    radialProgressText: { 
        position: 'absolute', 
        textAlign: 'center', 
        display: 'flex', 
        flexDirection: 'column', 
        lineHeight: 1 
    },
    radialProgressValue: { 
        fontSize: '1.8rem', 
        fontWeight: 'var(--font-weight-semibold)', 
        color: 'var(--text-primary)',
    },
    radialProgressLabel: { 
        color: 'var(--text-secondary)', 
        fontSize: '0.85rem', 
        marginTop: '0.25rem',
        fontWeight: 'var(--font-weight-medium)',
    },
    mainContent: { width: '100%', maxWidth: '1400px', padding: '2rem' },
    yearSelectorContainer: { 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        gap: '0.5rem', 
        marginBottom: '2rem',
        background: 'var(--background-secondary)',
        padding: '0.5rem', 
        borderRadius: 'var(--radius-medium)',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--shadow-small)'
    },
    yearSelectorButton: { 
        padding: '0.75rem 1.5rem', 
        border: 'none', 
        borderRadius: 'var(--radius-small)', 
        cursor: 'pointer', 
        backgroundColor: 'transparent', 
        color: 'var(--text-secondary)', 
        fontSize: '0.95rem', 
        fontWeight: 'var(--font-weight-medium)', 
        transition: 'all var(--transition-fast)',
        position: 'relative' as const
    },
    yearSelectorButtonActive: { 
        background: 'var(--background-primary)',
        color: 'var(--text-primary)', 
        boxShadow: 'var(--shadow-small)',
        fontWeight: 'var(--font-weight-semibold)'
    },
    separator: { width: '1px', height: '24px', backgroundColor: 'var(--glass-border)', margin: '0 0.5rem' },
    semestersContainer: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' },
    semesterColumn: { display: 'flex', flexDirection: 'column' },
    semesterTitle: { 
        color: 'var(--text-primary)', 
        fontSize: '1.4rem', 
        marginBottom: '1.5rem', 
        fontWeight: 'var(--font-weight-semibold)', 
        paddingBottom: '0.75rem', 
        borderBottom: '1px solid var(--glass-border)',
        letterSpacing: '-0.01em'
    },
    coursesGrid: { display: 'grid', gridTemplateColumns: '1fr', gap: '1.5rem', alignItems: 'start' },
    coursesGridSingle: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1.5rem', marginBottom: '2rem' },
    courseCard: { 
        background: 'var(--background-secondary)', 
        border: '1px solid var(--glass-border)', 
        borderRadius: 'var(--radius-medium)', 
        display: 'flex', 
        transition: 'all var(--transition-medium)', 
        position: 'relative', 
        overflow: 'hidden', 
        boxShadow: 'var(--shadow-small)',
        cursor: 'pointer'
    },
    statusIndicator: { width: '6px', flexShrink: 0 },
    courseCardContent: { padding: '1rem 1.25rem', width: '100%', display: 'flex', flexDirection: 'column', gap: '0.25rem' },
    courseCardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' },
    courseName: { 
        margin: 0, 
        fontSize: '1.1rem', 
        fontWeight: 'var(--font-weight-semibold)', 
        lineHeight: 1.3,
        color: 'var(--text-primary)',
    },
    courseCredits: { 
        background: 'var(--background-tertiary)', 
        border: '1px solid var(--glass-border)', 
        padding: '0.25rem 0.75rem', 
        borderRadius: 'var(--radius-full)', 
        fontSize: '0.85rem', 
        color: 'var(--text-primary)', 
        flexShrink: 0,
        fontWeight: 'var(--font-weight-medium)',
    },
    courseType: { 
        margin: '0 0 0.5rem 0', 
        color: 'var(--text-secondary)', 
        fontSize: '0.9rem',
        fontWeight: 'var(--font-weight-regular)'
    },
    statusSelectorContainer: { 
        marginTop: 'auto', 
        paddingTop: '0.75rem', 
        borderTop: '1px solid var(--glass-border)' 
    },
    statusSelector: {
        width: '100%',
        padding: '0.75rem 1rem',
        borderRadius: 'var(--radius-small)',
        border: '1px solid var(--glass-border)',
        background: 'var(--background-primary)',
        fontSize: '0.95rem',
        fontWeight: 'var(--font-weight-medium)',
        color: 'var(--text-primary)',
        cursor: 'pointer',
        outline: 'none',
        WebkitAppearance: 'none',
        appearance: 'none',
        backgroundImage: `url('data:image/svg+xml;utf8,<svg fill="rgb(107,114,126)" height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg"><path d="M7 10l5 5 5-5z"/></svg>')`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'left 0.75rem center',
        backgroundSize: '16px',
        paddingRight: '1rem',
        paddingLeft: '2.5rem',
        transition: 'all var(--transition-fast)',
    },
    lockedStatusContainer: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        padding: '0.5rem',
        borderRadius: '8px',
        border: '2px solid var(--border-color)',
        backgroundColor: '#f9fafb',
        cursor: 'not-allowed',
        height: '42px',
    },
    lockedStatusText: {
        fontSize: '0.9rem',
        fontWeight: 600,
    },
    prereqWarning: {
        background: '#fffbe6',
        border: '1px solid #ffe58f',
        color: '#d46b08',
        padding: '0.75rem',
        borderRadius: '8px',
        fontSize: '0.85rem',
        marginBottom: '0.75rem',
        lineHeight: 1.5,
    },
    sectionTitle: { 
        fontSize: '2rem', 
        fontWeight: 'var(--font-weight-bold)', 
        paddingBottom: '1rem', 
        marginBottom: '2rem', 
        borderBottom: '2px solid rgba(255, 255, 255, 0.2)',
        color: 'var(--text-on-glass)',
        textShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
        letterSpacing: '-0.01em',
        position: 'relative' as const,
        '::after': {
            content: '""',
            position: 'absolute',
            bottom: '-2px',
            left: 0,
            width: '60px',
            height: '2px',
            background: 'var(--accent-primary)',
            borderRadius: '1px'
        }
    },
    chartSection: { width: '100%', marginTop: '3rem' },
    chartContainer: { 
        position: 'relative', 
        height: '400px', 
        width: '100%', 
        padding: '2rem', 
        background: 'var(--glass-background)',
        backdropFilter: 'var(--glass-backdrop)',
        WebkitBackdropFilter: 'var(--glass-backdrop)',
        borderRadius: 'var(--radius-xl)', 
        border: '1px solid var(--glass-border)', 
        boxShadow: 'var(--shadow-large)', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        transition: 'all var(--transition-medium)'
    },
    emptyChartState: { color: 'var(--text-secondary-color)', fontSize: '1rem' },
    emptyStateMessage: {
        color: 'var(--text-secondary-color)',
        fontSize: '1rem',
        textAlign: 'center',
        padding: '3rem',
        backgroundColor: 'var(--panel-background)',
        borderRadius: '12px',
        border: '1px dashed var(--border-color)',
    },
    eventLogSection: { width: '100%', marginTop: '3rem' },
    eventLogContainer: {
        background: 'var(--panel-background)',
        borderRadius: '16px',
        border: '1px solid var(--border-color)',
        boxShadow: '0 4px 6px -1px var(--shadow-color)',
        maxHeight: '500px',
        overflowY: 'auto',
    },
    eventLogItem: {
        padding: '1rem 1.5rem',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        position: 'relative',
    },
    eventLogHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
    },
    eventLogCourseName: {
        fontWeight: 600,
        color: 'var(--text-color)',
    },
    eventLogTimestamp: {
        fontSize: '0.8rem',
        color: 'var(--text-secondary-color)',
    },
    eventLogChange: {
        margin: 0,
        fontSize: '0.9rem',
        color: 'var(--text-secondary-color)',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        flexWrap: 'wrap',
    },
    statusTag: {
        color: 'white',
        padding: '0.1rem 0.5rem',
        borderRadius: '12px',
        fontSize: '0.8rem',
        fontWeight: 600,
    },
    eventLogActions: {
        position: 'absolute',
        left: '1rem',
        top: '50%',
        transform: 'translateY(-50%)',
        display: 'flex',
        gap: '0.5rem',
        backgroundColor: 'var(--background-color)',
        padding: '0.25rem',
        borderRadius: '8px',
        boxShadow: '0 2px 4px var(--shadow-color)',
        opacity: 0,
    },
    actionButton: {
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        padding: '0.5rem',
        borderRadius: '6px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-secondary-color)',
        transition: 'background-color 0.2s, color 0.2s',
    },
    deleteButton: {
        color: '#ff3b30'
    },
    modalOverlay: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
    },
    modalContent: {
        backgroundColor: 'var(--panel-background)',
        padding: '2rem',
        borderRadius: '16px',
        width: '90%',
        maxWidth: '450px',
        boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)',
    },
    modalTitle: {
        marginTop: 0,
        fontSize: '1.5rem',
    },
    modalSubtitle: {
        marginTop: '-0.5rem',
        color: 'var(--text-secondary-color)',
        fontSize: '1rem',
        marginBottom: '1.5rem',
    },
    modalForm: {
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
    },
    formGroup: {
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
    },
    formInput: {
        padding: '0.75rem',
        borderRadius: '8px',
        border: '1px solid var(--border-color)',
        fontSize: '1rem',
        fontFamily: 'inherit',
    },
    modalActions: {
        display: 'flex',
        justifyContent: 'flex-end',
        gap: '0.75rem',
        marginTop: '1.5rem',
    },
    modalButton: {
        padding: '0.75rem 1.5rem',
        border: 'none',
        borderRadius: '8px',
        fontSize: '1rem',
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'background-color 0.2s ease',
    },
    cancelButton: {
        backgroundColor: '#e5e7eb',
        color: 'var(--text-color)',
    },
    saveButton: {
        backgroundColor: 'var(--accent-color)',
        color: 'white',
    },
    exportButton: {
        background: 'var(--glass-background)',
        backdropFilter: 'var(--glass-backdrop)',
        WebkitBackdropFilter: 'var(--glass-backdrop)',
        border: '1px solid var(--glass-border)',
        color: 'var(--text-on-glass)',
        width: '50px',
        height: '50px',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        transition: 'all var(--transition-fast)',
        boxShadow: 'var(--shadow-medium)',
        fontSize: '0.9rem',
        fontWeight: 'var(--font-weight-medium)',
    },
    darkModeToggle: {
        background: 'var(--glass-background)',
        backdropFilter: 'var(--glass-backdrop)',
        WebkitBackdropFilter: 'var(--glass-backdrop)',
        border: '1px solid var(--glass-border)',
        color: 'var(--text-on-glass)',
        width: '50px',
        height: '50px',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        transition: 'all var(--transition-fast)',
        boxShadow: 'var(--shadow-medium)',
        fontSize: '0.9rem',
        fontWeight: 'var(--font-weight-medium)',
    },
    exportOverlay: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000,
        color: 'white',
        fontSize: '1.5rem',
        fontWeight: 600,
    },
    filterContainer: {
        display: 'flex',
        gap: '1.5rem',
        marginBottom: '2rem',
        background: 'var(--glass-background)',
        backdropFilter: 'var(--glass-backdrop)',
        WebkitBackdropFilter: 'var(--glass-backdrop)',
        padding: '1.5rem',
        borderRadius: 'var(--radius-large)',
        border: '1px solid var(--glass-border)',
        alignItems: 'center',
        boxShadow: 'var(--shadow-medium)',
        flexWrap: 'wrap' as const
    },
    filterInput: {
        padding: '1rem 1.5rem',
        borderRadius: 'var(--radius-small)',
        border: '1px solid var(--glass-border)',
        background: 'var(--background-primary)',
        fontSize: '1rem',
        fontFamily: 'var(--font-family-primary)',
        fontWeight: 'var(--font-weight-regular)',
        color: 'var(--text-primary)',
        flexGrow: 1,
        minWidth: '250px',
        transition: 'all var(--transition-fast)',
        outline: 'none',
        boxShadow: 'var(--shadow-small)',
    },
    filterStatusButtons: {
        display: 'flex',
        gap: '0.5rem',
        background: 'var(--background-secondary)',
        padding: '0.25rem',
        borderRadius: 'var(--radius-small)',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--shadow-small)',
    },
    filterButton: {
        padding: '0.5rem 1rem',
        border: 'none',
        borderRadius: 'var(--radius-small)',
        cursor: 'pointer',
        backgroundColor: 'transparent',
        color: 'var(--text-secondary)',
        fontSize: '0.9rem',
        fontWeight: 'var(--font-weight-medium)',
        transition: 'all var(--transition-fast)',
    },
    filterButtonActive: {
        background: 'var(--background-primary)',
        color: 'var(--text-primary)',
        boxShadow: 'var(--shadow-small)',
        fontWeight: 'var(--font-weight-semibold)',
    },
    toastContainer: {
        position: 'fixed',
        bottom: '1rem',
        left: '1rem',
        zIndex: 2000,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
    },
    toast: {
        background: 'var(--glass-background)',
        backdropFilter: 'var(--glass-backdrop)',
        WebkitBackdropFilter: 'var(--glass-backdrop)',
        color: 'var(--text-on-glass)',
        padding: '1.25rem 1.75rem',
        borderRadius: 'var(--radius-large)',
        boxShadow: 'var(--shadow-large)',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        border: '1px solid var(--glass-border)',
        borderLeft: '4px solid #10b981',
        minWidth: '300px',
        textShadow: '0 1px 2px rgba(0, 0, 0, 0.1)',
    },
    toastCloseButton: {
        background: 'rgba(255, 255, 255, 0.2)',
        border: 'none',
        color: 'var(--text-on-glass)',
        fontSize: '1.2rem',
        cursor: 'pointer',
        padding: '0.25rem',
        lineHeight: 1,
        borderRadius: '50%',
        width: '28px',
        height: '28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all var(--transition-fast)',
        backdropFilter: 'blur(4px)',
    },
    
    // Graph styles
    graphSection: { 
        width: '100%', 
        marginTop: '3rem' 
    },
    graphContainer: {
        background: 'var(--background-secondary)',
        borderRadius: 'var(--radius-large)',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--shadow-medium)',
        padding: '2rem',
        position: 'relative',
        overflow: 'hidden'
    },
    graphCanvas: {
        width: '100%',
        height: 'auto',
        maxWidth: '800px',
        border: 'none',
        borderRadius: 'var(--radius-medium)',
        background: 'var(--background-primary)',
    },
    graphLegend: {
        display: 'flex',
        gap: '1.5rem',
        marginTop: '1.5rem',
        flexWrap: 'wrap' as const,
        justifyContent: 'center'
    },
    legendItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem'
    },
    legendColor: {
        width: '20px',
        height: '20px',
        borderRadius: '50%',
        border: '2px solid var(--glass-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '10px',
        color: 'white',
        fontWeight: 'bold'
    },
    legendLabel: {
        fontSize: '0.9rem',
        color: 'var(--text-secondary)',
        fontWeight: 'var(--font-weight-medium)'
    },
    
    // Enhanced Chart styles
    chartHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.5rem',
        flexWrap: 'wrap' as const,
        gap: '1rem'
    },
    projectionInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        background: 'var(--background-tertiary)',
        padding: '0.5rem 1rem',
        borderRadius: 'var(--radius-small)',
        border: '1px solid var(--glass-border)'
    },
    projectionLabel: {
        fontSize: '0.9rem',
        color: 'var(--text-secondary)',
        fontWeight: 'var(--font-weight-medium)'
    },
    projectionDate: {
        fontSize: '0.9rem',
        color: 'var(--text-primary)',
        fontWeight: 'var(--font-weight-semibold)'
    },
    
    // Analytics Dashboard styles
    analyticsSection: {
        width: '100%',
        marginTop: '3rem'
    },
    analyticsGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
        gap: '2rem',
        marginTop: '1.5rem'
    },
    analyticsCard: {
        background: 'var(--background-secondary)',
        borderRadius: 'var(--radius-large)',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--shadow-medium)',
        padding: '2rem',
        transition: 'all var(--transition-medium)'
    },
    cardTitle: {
        fontSize: '1.3rem',
        fontWeight: 'var(--font-weight-semibold)',
        color: 'var(--text-primary)',
        margin: '0 0 1.5rem 0',
        borderBottom: '2px solid var(--glass-border)',
        paddingBottom: '0.75rem'
    },
    metricsGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
        gap: '1.5rem'
    },
    metricItem: {
        textAlign: 'center' as const
    },
    metricValue: {
        fontSize: '2.2rem',
        fontWeight: 'var(--font-weight-bold)',
        color: 'var(--accent-primary)',
        marginBottom: '0.25rem'
    },
    metricLabel: {
        fontSize: '0.9rem',
        color: 'var(--text-secondary)',
        fontWeight: 'var(--font-weight-medium)'
    },
    yearProgressGrid: {
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
    },
    yearProgressItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '1rem'
    },
    yearLabel: {
        fontSize: '0.95rem',
        fontWeight: 'var(--font-weight-medium)',
        color: 'var(--text-primary)',
        minWidth: '60px'
    },
    yearProgressBar: {
        flex: 1,
        height: '12px',
        background: 'var(--background-tertiary)',
        borderRadius: 'var(--radius-full)',
        overflow: 'hidden',
        border: '1px solid var(--glass-border)'
    },
    yearProgressFill: {
        height: '100%',
        borderRadius: 'var(--radius-full)',
        transition: 'all var(--transition-medium)'
    },
    yearProgressText: {
        fontSize: '0.85rem',
        color: 'var(--text-secondary)',
        fontWeight: 'var(--font-weight-medium)',
        minWidth: '80px',
        textAlign: 'left' as const
    },
    recommendationsList: {
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
    },
    recommendation: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.75rem 1rem',
        background: 'var(--background-tertiary)',
        borderRadius: 'var(--radius-small)',
        border: '1px solid var(--glass-border)',
        fontSize: '0.9rem',
        color: 'var(--text-primary)'
    },
    recommendationIcon: {
        fontSize: '1.2rem'
    }
};

const container = document.getElementById('root');
if (container) {
    createRoot(container).render(
        <CurriculumProvider>
            <App />
        </CurriculumProvider>
    );
}