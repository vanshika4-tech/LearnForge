const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
let token = "";
let pending = Promise.resolve();
function save(path, body) {
  const owner = token;
  const operation = pending.then(async () => {
    if (!owner || token !== owner) throw Error("Session changed");
    const response = await request("/api/progress/" + path, {
      method:"POST", keepalive:true, headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
    });
    if (!response.ok) throw Error("Could not save progress. Check your session and retry.");
    return response.json();
  });
  pending = operation.catch(() => {});
  return operation;
}

const request = (path, options = {}) => fetch(baseUrl + path, {
  ...options,
  headers: { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
});

const normalizeSubject = subject => ({
  ...subject,
  course: subject.description?.trim() || "Subjects",
  shortName: subject.name
});

export const api = {

  addSubject: async (course, name) => {
    const response = await request("/api/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description: course })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not add subject");
    return normalizeSubject(data.subject);
  },

  logout: async () => {
    const response = request("/api/logout", { method: "POST" });
    token = "";
    await response;
  },

  getSubjects: async () => {
    const response = await request("/api/subjects");

    if (!response.ok) {
      throw new Error("Failed to fetch subjects");
    }

    const data = await response.json();

    return data.subjects.map(normalizeSubject);
  },

  
login: async (email, password) => {
  const response = await request("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Login failed");
  }

  token = data.token;
  return data.user;
},

signup: async (name, email, password) => {
  const response = await request("/api/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Signup failed");
  }

  return data.user;
},

  uploadDocument: async (file, subjectId, kind) => {
  const formData = new FormData();

  formData.append("file", file.raw);
  formData.append("subjectId", subjectId);
  formData.append("kind", kind);

  const response = await request("/api/upload", {
    method: "POST",
    body: formData
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message || "File upload failed");
  }

  return await response.json();
},

  getFiles: async (subjectId) => {
    const response = await request("/api/documents?" + new URLSearchParams({ subjectId }));
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not load study material");
    return data.documents.map((document) => ({
      id: document.id,
      name: document.file_name,
      date: document.created_at ? new Date(document.created_at).toLocaleDateString() : "",
      kind: document.kind,
      processed: document.processed
    }));
  },

  preprocessDocument: async (documentId) => {
    const response = await request(`/api/preprocess/${documentId}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not read the document");
  },

  getImportantTopics: async (subjectId, documentId, signal) => {
    const response = await request("/api/topics?" + new URLSearchParams({ subjectId, documentId }), { signal });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.topics?.length) throw new Error(data?.message || "Could not extract topics from this document.");
    return data.topics;
  },

  getTopicExplanation: async (subjectId, documentId, topicId, signal) => {
    const response = await request("/api/learn", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectId, documentId, topicId })
    });
    const data = await response.json().catch(() => null);
    if (!data || data.subjectId !== subjectId || data.documentId !== documentId || data.topicId !== topicId) {
      throw new Error(data?.message || "Could not verify the explanation for this topic.");
    }
    if (!response.ok && !data.retryable) throw new Error(data.message);
    return data;
  },

  generateLecture: async (topic, subjectId, documentId, signal, retry = false) => {
    const response = await request("/api/generate-lecture", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, subjectId, topicKey: topic.id, topic: topic.name, custom: topic.custom, retry })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not prepare this lecture.");
    if (!data.lectureId || data.documentId !== documentId || data.subjectId !== subjectId ||
        data.topicKey !== topic.id || data.topic !== topic.name || !data.text?.trim()) {
      throw new Error("The lecture does not match the selected document and topic.");
    }
    return data;
  },

  generateAudio: async (lecture, signal) => {
    const { documentId, subjectId, topic, topicKey, lectureId, sourceOnly } = lecture;
    const response = await request("/api/generate-audio", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, subjectId, topic, topicKey, lectureId, useSource: sourceOnly })
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      const error = new Error(data.message || "Could not generate speech.");
      error.expired = response.status === 409;
      throw error;
    }
    const file = await request(data.audioUrl, { signal });
    if (!file.ok) throw new Error("Could not download this recording. Retry to load it again.");
    const blob = await file.blob();
    if (blob.size <= 44 || await blob.slice(0, 4).text() !== "RIFF") throw new Error("The recording is not a readable WAV file.");
    return { url: URL.createObjectURL(blob), filename: data.filename, duration: data.durationSeconds };
  },

  generateQuiz: async (topicKey, subjectId, documentId, signal) => {
    const response = await request("/api/quiz?" + new URLSearchParams({ topicKey, subjectId, documentId }), { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not prepare the quiz.");
    if (data.subjectId !== subjectId || data.documentId !== documentId || data.topicKey !== topicKey ||
        !data.attemptId || !data.questions?.length || !data.questions.every(item =>
          item.q && item.o?.length === 4 && new Set(item.o).size === 4)) {
      throw new Error("The quiz did not pass validation for this document.");
    }
    return data;
  },

  getProgress: async (subjectId) => {
    const response = await request("/api/progress?" + new URLSearchParams({ subjectId }));
    if (!response.ok) throw new Error("Could not load your progress");
    return response.json();
  },

  topicProgress: body => save("topic",body),
  savePlayback: (filename,body) => save("audio/" + encodeURIComponent(filename),body),
  overview: async signal => {
    await pending;
    const response = await request("/api/progress/overview",{signal});
    if (!response.ok) throw Error("Unable to load learning activity. Check your connection or sign in again.");
    return response.json();
  },
  recording: async (topicKey,subjectId,documentId,signal) => {
    await pending;
    const response = await request("/api/progress/recording?" + new URLSearchParams({topicKey,subjectId,documentId}),{signal});
    if (!response.ok) throw Error("Unable to check saved recordings.");
    const data = await response.json();
    if (!data) return null;
    const {lecture,filename,position,durationSeconds:duration} = data;
    if (lecture.documentId !== documentId || lecture.subjectId !== subjectId || lecture.topicKey !== topicKey)
      throw Error("Recording context changed.");
    const file = await request(data.audioUrl,{signal});
    if (!file.ok) throw Error("Unable to download saved audio.");
    return {lecture,audio:{filename,position,duration,url:URL.createObjectURL(await file.blob())}};
  },

  submitQuiz: async (subjectId, topicKey, answers, attemptId, documentId) => {
    const response = await request("/api/progress/quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectId, topicKey, answers, attemptId, documentId })
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || "Could not save your quiz. Try again.");
      error.expired = response.status === 404 || response.status === 409;
      throw error;
    }
    if (data.attemptId !== attemptId || data.topicKey !== topicKey || data.subjectId !== subjectId ||
        data.documentId !== documentId || !data.completedAt || data.questions?.length !== answers.length) {
      throw new Error("Could not verify the saved result. Retry your submission.");
    }
    return data;
  }

};

export default api;