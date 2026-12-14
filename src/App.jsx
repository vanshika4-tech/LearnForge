import React, { useEffect, useState } from "react";
import { api } from "./api/learnforge.js";
import Sidebar from "./components/Sidebar.jsx";
import Btn from "./components/Btn.jsx";
import { Modal } from "./components/Loading.jsx";
import Auth from "./pages/Auth.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Material from "./pages/Material.jsx";
import Upload from "./pages/Upload.jsx";
import Processing from "./pages/Processing.jsx";
import Topics from "./pages/Topics.jsx";
import Learn from "./pages/Learn.jsx";
import Audio from "./pages/Audio.jsx";
import Quiz from "./pages/Quiz.jsx";
import Progress from "./pages/Progress.jsx";
import Profile from "./pages/Profile.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [page, setPage] = useState("dashboard");
  const [choice, setTopic] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [profileDetails, setProfileDetails] = useState({});
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [subjectError, setSubjectError] = useState("");
  const [subjectRetry, setSubjectRetry] = useState(0);
  const [serverFiles, setServerFiles] = useState([]);
  const [filesRevision, setFilesRevision] = useState(0);
  const [filesError, setFilesError] = useState("");
  const [selection, setSelection] = useState(null);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [notes, setNotes] = useState([]);
  const [pyqs, setPyqs] = useState([]);

  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId);
  const files = serverFiles.filter(file => file.subjectId === selectedSubjectId);
  const current = files.find(file => file.id === selection) || files[0];
  const documentId = current?.id;
  const topics = result?.file === current ? result?.topics || [] : [];
  const topic = choice?.file === current ? choice?.value || topics[0] : topics[0];

  useEffect(() => {
    if (!current?.processed) return;
    const controller = new AbortController();
    const { signal } = controller;
    setResult(null);
    api.getImportantTopics(selectedSubjectId, documentId, signal).then(topics => {
      if (!signal.aborted) setResult({ file: current, topics });
    }).catch(error => {
      if (!signal.aborted) setResult({ file: current, error: error.message });
    });
    return () => controller.abort();
  }, [current, selectedSubjectId, documentId, retry]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setSubjectError("");
    api.getSubjects().then((items) => {
      if (!active) return;
      setSubjects(items);
      setSelectedSubjectId((id) => items.some((item) => item.id === id) ? id : items[0]?.id ?? null);
    }).catch((error) => {
      if (active) setSubjectError(error.message);
    });
    return () => { active = false; };
  }, [user, subjectRetry]);

  useEffect(() => {
    if (!user || !selectedSubjectId) return;
    setTopic(null);
    setSelection(null);
    setResult(null);
    setNotes([]);
    setPyqs([]);
  }, [user, selectedSubjectId]);

  useEffect(() => {
    if (!user || !selectedSubjectId) return;
    let active = true;
    setServerFiles([]);
    setFilesError("");
    setLoadingFiles(true);
    api.getFiles(selectedSubjectId).then((files) => {
      if (active) setServerFiles(files.map((file) => ({ ...file, subjectId: selectedSubjectId })));
    }).catch((error) => {
      if (active) setFilesError(error.message);
    }).finally(() => { if (active) setLoadingFiles(false); });
    return () => { active = false; };
  }, [user, selectedSubjectId, filesRevision]);

  const refreshFiles = (id = null) => { setSelection(id); setServerFiles([]); setFilesRevision(revision => revision + 1); };

  const addSubject = async (course, name) => {
    const newSubject = await api.addSubject(course, name);
    setSubjects((current) => [...current, newSubject]);
    setSelectedSubjectId(newSubject.id);
    setPage("material");
  };

  const selectSubject = (id) => {
    setSelectedSubjectId(Number(id));
    setPage("material");
    setSidebarOpen(false);
  };

  const go = (next, nextTopic) => {
    if (nextTopic) setTopic({ file: current, value: nextTopic });
    setPage(next);
    setSidebarOpen(false);
    window.scrollTo(0, 0);
  };

  const authenticate = (account) => {
    let details = {};
    try {
      const stored = JSON.parse(localStorage.getItem("voxprep.profile." + account.id));
      if (typeof stored?.branch === "string" && typeof stored.semester === "string") {
        details = { branch: stored.branch, semester: stored.semester };
      }
    } catch {
      // Profile entry is optional when browser storage is unavailable.
    }
    setProfileDetails(details);
    setUser(account);
  };

  const saveProfile = (details) => {
    localStorage.setItem("voxprep.profile." + user.id, JSON.stringify(details));
    setProfileDetails(details);
  };

  const logout = () => {
    api.logout().catch(console.error);
    setUser(null);
    setProfileDetails({});
    setSubjects([]);
    setSelectedSubjectId(null);
    setTopic(null);
    setServerFiles([]);
    setSelection(null);
    setResult(null);
    setConfirmLogout(false);
    setPage("dashboard");
    setNotes([]);
    setPyqs([]);
  };

  if (!user) return <Auth mode={authMode} setMode={setAuthMode} onAuth={authenticate} />;

  const profileUser = { ...user, ...profileDetails };

  const subjectProps = { selectedSubject, selectedSubjectId, subjects, onSubjectChange: selectSubject };

  const renderPage = () => {
    if ((!topic && ["learn", "audio", "quiz"].includes(page)) ||
        (topic?.custom && ["learn", "quiz"].includes(page))) {
      return (
        <>
          <p>{selectedSubject ? "Choose a topic for this subject." : "Select or add a subject to begin."}</p>
          <Btn onClick={() => go(selectedSubject ? "topics" : "material")}>
            {selectedSubject ? "View topics" : "Manage subjects"}
          </Btn>
        </>
      );
    }
    if (page === "upload" && !selectedSubject) return <p>Select or add a subject before uploading.</p>;
    switch (page) {
      case "dashboard": return <Dashboard user={profileUser} go={go} topics={topics} files={files} subjectId={selectedSubjectId} />;
      case "material": return <Material files={files} go={go} {...subjectProps} onAddSubject={addSubject} />;
      case "upload": return <Upload key={selectedSubjectId} go={go} notes={notes} pyqs={pyqs} setNotes={setNotes} setPyqs={setPyqs} subjectId={selectedSubjectId} selectedSubject={selectedSubject} onComplete={() => { setNotes([]); setPyqs([]); refreshFiles(); }} />;
      case "processing": return <Processing go={go} />;
      case "topics": return <Topics key={selectedSubjectId} go={go} subject={selectedSubject}
        files={files} current={current} topics={topics} loading={loadingFiles || (current?.processed && result?.file !== current)}
        error={current && result?.file === current ? result.error : ""}
        select={id => { setTopic(null); setSelection(id); }}
        retry={() => setRetry(value => value + 1)} refresh={refreshFiles} />;
      case "learn": return <Learn key={[user.id, selectedSubjectId, documentId, topic.id].join(":")}
        topic={topic} go={go} subjectId={selectedSubjectId} file={current} />;
      case "audio": return current?.kind !== "notes" ? <p>Select class notes on the Topics page to play a lecture.</p> : <Audio key={[user.id, selectedSubjectId, documentId].join(":")} topics={topics} topic={topic} go={go} subjectId={selectedSubjectId} documentId={documentId} />;
      case "quiz": return <Quiz key={[user.id, selectedSubjectId, documentId, topic.id].join(":")} topic={topic} go={go} subjectId={selectedSubjectId} documentId={documentId} />;
      case "progress": return <Progress key={selectedSubjectId} subject={selectedSubject?.name} subjectId={selectedSubjectId} topics={topics} />;
      case "profile": return <Profile user={profileUser} onSave={saveProfile} subject={selectedSubject?.name} onLogout={() => setConfirmLogout(true)} />;
      default: return <Dashboard user={profileUser} go={go} topics={topics} files={files} subjectId={selectedSubjectId} />;
    }
  };

  return (
    <div className="shell">
      <Sidebar page={page} go={go} open={sidebarOpen} onLogout={() => setConfirmLogout(true)}
        subjects={subjects} selectedSubjectId={selectedSubjectId} onSubjectChange={selectSubject} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="top">
          <button className="btn ghost sm" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle menu">☰</button>
          <span className="row" style={{ gap: 8 }}><span className="dot">L</span><b style={{ fontFamily: "Sora, Inter, sans-serif" }}>LearnForge</b></span>
          <span className="dot" style={{ background: "#ecedf5", color: "var(--ink)" }}>{user.name[0]}</span>
        </div>
        <main className="main">
          {subjectError && <p role="alert">{subjectError} <Btn onClick={() => setSubjectRetry((attempt) => attempt + 1)}>Retry</Btn></p>}
          {filesError && <p role="alert">{filesError} <Btn onClick={() => refreshFiles()}>Retry</Btn></p>}
          {["dashboard", "progress"].includes(page) && current && (
            <p className="muted">Document: {current.name} <button className="pill" onClick={() => go("topics")}>Change document</button></p>
          )}
          {page !== "topics" && current && result?.file === current && result.error &&
            <p role="alert">{result.error} <Btn onClick={() => setRetry(value => value + 1)}>Retry</Btn></p>}
          {renderPage()}
        </main>
      </div>
      {confirmLogout && (
        <Modal title="Log out of LearnForge?" onClose={() => setConfirmLogout(false)}>
          <p className="muted" style={{ fontSize: 14 }}>Your uploaded notes stay on your account.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn variant="ghost" size="sm" onClick={() => setConfirmLogout(false)}>Stay signed in</Btn>
            <Btn size="sm" onClick={logout}>Log out</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
