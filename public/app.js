const form = document.getElementById("chatForm");
const promptInput = document.getElementById("prompt");
const messages = document.getElementById("messages");
const modelSelect = document.getElementById("model");
const chatList = document.getElementById("chatList");
const newChatBtn = document.getElementById("newChatBtn");
const promptList = document.getElementById("promptList");
const promptHeader = document.getElementById("promptHeader");
const modelInfo = document.getElementById("modelInfo");
const docUpload = document.getElementById("docUpload");
const docList = document.getElementById("docList");

let availableModels = [];
let documents = [];

// ===== MODELS CONFIGURATION =====
const MODELS = [
  {
    id: "qwen3:8b",
    label: "Qwen3 8B",
    mode: "deep",
    modeLabel: "Deep Work"
  },
  {
    id: "qwen3:4b",
    label: "Qwen3 4B",
    mode: "fast",
    modeLabel: "Fast"
  },
  {
    id: "deepseek-r1:8b",
    label: "DeepSeek R1 8B",
    mode: "critic",
    modeLabel: "Critic"
  },
  {
    id: "gemma3:12b",
    label: "Gemma 3 12B",
    mode: "writer",
    modeLabel: "Writer"
  },
  {
    id: "llama3.2",
    label: "Llama 3.2",
    mode: "backup",
    modeLabel: "Backup"
  }
];

// Default model and mode
let selectedModel = "qwen3:8b";
let activeMode = "deep";
let activePreset = null;

// ===== SYSTEM PROMPT =====
const SYSTEM_PROMPT = `Du er KonceptLab Local, en lokal studie- og konceptudviklingsassistent.
Svar på dansk.
Vær direkte, konkret og struktureret.
Brug fagbegreber fra UX, digital konceptudvikling og strategisk kommunikation når relevant.
Hvis brugerens input er uklart, peg på hvad der mangler i stedet for at opfinde kontekst.
Undgå at gentage prompten.
Lever kun det ønskede output.`;

// ===== PRESET INSTRUCTIONS =====
const PRESET_INSTRUCTIONS = {
  critique: `Du er en skarp sparringspartner i digital konceptudvikling. Kritiser konceptet ud fra:
1. Svageste antagelse
2. Uklart målgruppefit
3. UX-friktion
4. Forretningslogik
5. Hvad der bør valideres først
Vær direkte og konkret.

Brugerens projekt:`,

  assumption: `Find den ene svageste antagelse i dette koncept. Forklar hvorfor den er kritisk, hvordan den kan falsificeres, og hvilken test der hurtigst kan validere den.

Brugerens projekt:`,

  interview: `Lav en semistruktureret interviewguide baseret på dette projekt. Inkludér:
1. Formål
2. Temaer
3. Åbne hovedspørgsmål
4. Opfølgende spørgsmål
5. Hvad vi forsøger at validere
Undgå ledende spørgsmål.

Brugerens projekt:`,

  report: `Lav en klar rapportstruktur baseret på brugerens projekt.
Inkludér:
1. Indledning
2. Problemfelt
3. Problemformulering
4. Metode
5. Analyse
6. Indsigter
7. Konceptudvikling
8. Validering
9. Konklusion
Giv korte noter til hvad hvert afsnit skal indeholde.

Brugerens projekt:`,

  diamond: `Map projektet til Double Diamond:
Discover, Define, Develop, Deliver.
For hver fase: angiv aktiviteter, metoder, output og hvad der stadig mangler.

Brugerens projekt:`,

  mvp: `Afgræns konceptet til en MVP. Del op i:
Must-have, Should-have, Could-have og Won't-have.
Forklar hvad der skal bygges først for at teste kerneværdien.

Brugerens projekt:`,

  academic: `Omskriv teksten til et mere akademisk og rapportegnet sprog uden at gøre den unødvendigt tung. Bevar meningen, men gør argumentationen klarere.

Brugerens tekst:`,

  journey: `Lav en simpel UX-brugerrejse med:
1. Situation/kontekst
2. Trigger
3. Første handling
4. Kerneinteraktion
5. Friktion
6. Værdi for brugeren
7. Efterfølgende handling

Brugerens projekt:`
};

const PRESET_LABELS = {
  critique: "Kritiser",
  assumption: "Antagelse",
  interview: "Interview",
  report: "Rapport",
  diamond: "Double Diamond",
  mvp: "MVP",
  academic: "Akademisk",
  journey: "User Journey"
};

// ===== CHAT HISTORY STATE =====
let chats = [];
let currentChatId = null;
let currentWorkMode = "deep"; // Default: Deep Work

// ===== LOADING STATE =====
let isLoading = false;

function setLoadingState(loading) {
  isLoading = loading;
  const sendBtn = document.querySelector('.send-btn');
  if (sendBtn) {
    sendBtn.disabled = loading;
  }
}

// ===== PROJECT STATE (Arbejdsprojekter) =====
let projects = [];
let currentProjectId = null;

// ===== KNOWLEDGE BASE STATE (Kildebanker) =====
let knowledgeBases = [];
let currentKnowledgeBaseId = null;
let activeKnowledgeBaseIds = []; // Valgte kildebanker for retrieval

// Legacy support - will be migrated
let workspaces = []; // TEMP: for migration only

// ===== WORKSPACE FUNCTIONS =====

function loadWorkspacesFromStorage() {
  try {
    const stored = localStorage.getItem("gabriel_ai_workspaces");
    const storedCurrent = localStorage.getItem("gabriel_ai_current_workspace");

    if (stored) {
      workspaces = JSON.parse(stored);
      // Remove any legacy hardcoded workspaces (Glyptoteket, ForgeLab, etc.)
      const legacyNames = ["Glyptoteket", "ForgeLab", "FlowEffekt", "Portfolio", "Eksamen"];
      workspaces = workspaces.filter(w => !legacyNames.includes(w.name) || w.isDefault);
    } else {
      // Create only General as fallback
      workspaces = [{
        id: "general",
        name: "General",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isDefault: true
      }];
      saveWorkspacesToStorage();
    }

    if (storedCurrent && workspaces.find((w) => w.id === storedCurrent)) {
      currentWorkspaceId = storedCurrent;
    } else {
      currentWorkspaceId = workspaces.find((w) => w.isDefault)?.id || workspaces[0]?.id;
    }
  } catch (error) {
    console.error("Kunne ikke hente workspaces:", error);
    workspaces = [];
  }
}

function saveWorkspacesToStorage() {
  try {
    localStorage.setItem("gabriel_ai_workspaces", JSON.stringify(workspaces));
    if (currentWorkspaceId) {
      localStorage.setItem("gabriel_ai_current_workspace", currentWorkspaceId);
    }
  } catch (error) {
    console.error("Kunne ikke gemme workspaces:", error);
  }
}

function createWorkspace(name) {
  const newWorkspace = {
    id: generateId(),
    name: name,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDefault: false
  };

  workspaces.push(newWorkspace);
  saveWorkspacesToStorage();

  currentWorkspaceId = newWorkspace.id;
  renderWorkspaceUI();

  // Opret en ny chat i det nye workspace
  createNewChat();
}

function switchToWorkspace(workspaceId) {
  if (!workspaces.find((w) => w.id === workspaceId)) return;

  currentWorkspaceId = workspaceId;
  saveWorkspacesToStorage();

  // Opdater UI
  renderWorkspaceUI();

  // Find og skift til første chat i dette workspace
  const workspaceChats = chats.filter((c) => c.workspaceId === workspaceId);
  if (workspaceChats.length > 0) {
    switchToChat(workspaceChats[0].id);
  } else {
    createNewChat();
  }

  renderChatList();
  renderDocumentList();
}

function deleteWorkspace(workspaceId) {
  const workspace = workspaces.find((w) => w.id === workspaceId);
  
  // Cannot delete if it's the last notebook
  if (workspaces.length <= 1) {
    alert("Du skal have mindst én notesbog.");
    return;
  }

  const chatCount = chats.filter((c) => c.workspaceId === workspaceId).length;
  const docCount = documents.filter((d) => d.workspaceId === workspaceId).length;

  let confirmMsg = `Slet notesbog "${workspace.name}"?`;
  if (chatCount > 0 || docCount > 0) {
    confirmMsg += `\n\nDette vil også slette:\n- ${chatCount} samtaler\n- ${docCount} kilder`;
  }

  if (!confirm(confirmMsg)) return;

  // Slet tilknyttede chats og dokumenter
  chats = chats.filter((c) => c.workspaceId !== workspaceId);
  documents = documents.filter((d) => d.workspaceId !== workspaceId);

  saveChatsToStorage();
  saveDocumentsToStorage();

  // Fjern workspace
  workspaces = workspaces.filter((w) => w.id !== workspaceId);
  saveWorkspacesToStorage();

  // Skift til en anden notesbog
  const remainingWorkspace = workspaces[0];
  if (remainingWorkspace) {
    currentWorkspaceId = remainingWorkspace.id;
    switchToWorkspace(remainingWorkspace.id);
  }

  renderWorkspaceUI();
}

function migrateExistingData() {
  // Check if already migrated to v2
  if (localStorage.getItem("konceptlab_migrated_v2")) {
    return;
  }

  // MIGRATION: Old workspaces -> projects
  const oldWorkspaces = localStorage.getItem("gabriel_ai_workspaces");
  if (oldWorkspaces) {
    try {
      const oldData = JSON.parse(oldWorkspaces);
      // Convert old workspaces to projects
      projects = oldData.map(w => ({
        id: w.id,
        name: w.name,
        description: w.description || "",
        createdAt: w.createdAt,
        updatedAt: w.updatedAt
      }));
      
      // Set current project
      const oldCurrent = localStorage.getItem("gabriel_ai_current_workspace");
      if (oldCurrent && projects.find(p => p.id === oldCurrent)) {
        currentProjectId = oldCurrent;
      } else {
        currentProjectId = projects[0]?.id;
      }
      
      saveProjectsToStorage();
      console.log("Migrated old workspaces to projects");
    } catch (e) {
      console.error("Migration failed:", e);
    }
  }

  // MIGRATION: Chats workspaceId -> projectId
  if (chats.length > 0) {
    chats.forEach((chat) => {
      if (chat.workspaceId && !chat.projectId) {
        chat.projectId = chat.workspaceId;
        delete chat.workspaceId;
      }
      // If no projectId at all, assign to current project
      if (!chat.projectId && currentProjectId) {
        chat.projectId = currentProjectId;
      }
    });
    saveChatsToStorage();
    console.log("Migrated chats to new format");
  }

  // MIGRATION: Documents workspaceId -> knowledgeBaseId
  // If old documents exist without knowledgeBaseId, create a default knowledge base
  const oldDocs = localStorage.getItem("gabriel_ai_documents");
  if (oldDocs) {
    try {
      const docs = JSON.parse(oldDocs);
      const needsKB = docs.some(d => d.workspaceId && !d.knowledgeBaseId);
      
      if (needsKB && knowledgeBases.length === 0) {
        // Create a default knowledge base for migrated documents
        const defaultKB = {
          id: generateId(),
          name: "Migrerede dokumenter",
          description: "Automatisk oprettet ved migration fra gammel version",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        knowledgeBases.push(defaultKB);
        currentKnowledgeBaseId = defaultKB.id;
        saveKnowledgeBasesToStorage();
        
        // Assign documents to this KB
        docs.forEach(d => {
          if (d.workspaceId && !d.knowledgeBaseId) {
            d.knowledgeBaseId = defaultKB.id;
            delete d.workspaceId;
          }
        });
        
        documents = docs;
        saveDocumentsToStorage();
        console.log("Migrated documents to knowledge base format");
      }
    } catch (e) {
      console.error("Document migration failed:", e);
    }
  }

  // Mark as migrated
  localStorage.setItem("konceptlab_migrated_v2", "true");
  console.log("Migration to v2 complete");
}

function renderWorkspaceUI() {
  const notebookList = document.getElementById("notebookList");
  const info = document.getElementById("workspaceInfo");
  const deleteBtn = document.getElementById("deleteWorkspaceBtn");

  // Render custom notebook list
  if (notebookList) {
    notebookList.innerHTML = "";
    
    workspaces.forEach((workspace) => {
      const item = document.createElement("div");
      item.className = `notebook-item ${workspace.id === currentWorkspaceId ? 'active' : ''}`;
      item.onclick = () => switchToWorkspace(workspace.id);
      
      const name = document.createElement("span");
      name.className = "notebook-name";
      name.textContent = workspace.name;
      
      item.appendChild(name);
      notebookList.appendChild(item);
    });
  }

  // Opdater info med samtaler og kilder count
  const current = workspaces.find((w) => w.id === currentWorkspaceId);
  if (current && info) {
    const chatCount = chats.filter((c) => c.workspaceId === currentWorkspaceId).length;
    const docCount = documents.filter((d) => d.workspaceId === currentWorkspaceId).length;
    info.textContent = `${chatCount} samtaler · ${docCount} kilder`;
  }

  // Update topbar with notebook name
  updateTopbar();

  // Enable/disable delete knap - must keep at least one notebook
  if (deleteBtn) {
    const canDelete = workspaces.length > 1;
    deleteBtn.disabled = !canDelete;
    deleteBtn.style.opacity = canDelete ? "1" : "0.3";
    deleteBtn.title = canDelete ? "Slet notesbog" : "Du skal have mindst én notesbog";
  }
}

function updateTopbar() {
  const project = projects.find((p) => p.id === currentProjectId);
  const projectNameEl = document.getElementById("projectName");
  const knowledgeLabelEl = document.getElementById("knowledgeLabel");
  
  if (projectNameEl && project) {
    projectNameEl.textContent = project.name;
  }
  
  if (knowledgeLabelEl) {
    if (activeKnowledgeBaseIds.length === 0) {
      knowledgeLabelEl.textContent = "ingen kilder";
    } else {
      const activeNames = activeKnowledgeBaseIds
        .map(id => knowledgeBases.find(kb => kb.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      knowledgeLabelEl.textContent = activeKnowledgeBaseIds.length === 1 
        ? activeNames 
        : `${activeKnowledgeBaseIds.length} kilder`;
    }
  }
}

function getWorkspaceChats() {
  return chats.filter((c) => c.workspaceId === currentWorkspaceId);
}

// ===== PROJECT FUNCTIONS =====

function loadProjectsFromStorage() {
  try {
    const stored = localStorage.getItem("konceptlab_projects");
    const storedCurrent = localStorage.getItem("konceptlab_current_project");

    if (stored) {
      projects = JSON.parse(stored);
    } else {
      // Create only General as fallback - no predefined projects
      projects = [{
        id: "general",
        name: "General",
        description: "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }];
      saveProjectsToStorage();
    }

    if (storedCurrent && projects.find((p) => p.id === storedCurrent)) {
      currentProjectId = storedCurrent;
    } else {
      currentProjectId = projects[0]?.id;
    }
  } catch (error) {
    console.error("Kunne ikke hente projekter:", error);
    projects = [];
  }
}

function saveProjectsToStorage() {
  try {
    localStorage.setItem("konceptlab_projects", JSON.stringify(projects));
    if (currentProjectId) {
      localStorage.setItem("konceptlab_current_project", currentProjectId);
    }
  } catch (error) {
    console.error("Kunne ikke gemme projekter:", error);
  }
}

function createProject(name) {
  const newProject = {
    id: generateId(),
    name: name,
    description: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  projects.push(newProject);
  saveProjectsToStorage();

  currentProjectId = newProject.id;
  renderProjectUI();

  // Opret en ny chat i det nye projekt
  createNewChat();
}

function switchToProject(projectId) {
  if (!projects.find((p) => p.id === projectId)) return;

  currentProjectId = projectId;
  saveProjectsToStorage();

  renderProjectUI();

  // Find og skift til første chat i dette projekt
  const projectChats = chats.filter((c) => c.projectId === projectId);
  if (projectChats.length > 0) {
    switchToChat(projectChats[0].id);
  } else {
    createNewChat();
  }

  renderChatList();
  updateTopbar();
}

function deleteProject(projectId) {
  const project = projects.find((p) => p.id === projectId);
  if (!project) return;

  if (projects.length <= 1) {
    alert("Du skal have mindst ét projekt.");
    return;
  }

  const chatCount = chats.filter((c) => c.projectId === projectId).length;

  openConfirmModal({
    title: "Slet projekt",
    message: `Slet "${project.name}"?\n\nDette vil også slette ${chatCount} samtale${chatCount !== 1 ? 'r' : ''}.`,
    confirmText: "Slet",
    isDanger: true,
    onConfirm: () => {
      chats = chats.filter((c) => c.projectId !== projectId);
      saveChatsToStorage();

      projects = projects.filter((p) => p.id !== projectId);
      saveProjectsToStorage();

      const remainingProject = projects[0];
      if (remainingProject) {
        currentProjectId = remainingProject.id;
        switchToProject(remainingProject.id);
      }

      renderProjectUI();
    }
  });
}

function renderProjectUI() {
  const projectList = document.getElementById("projectList");
  const deleteBtn = document.getElementById("deleteProjectBtn");

  if (projectList) {
    projectList.innerHTML = "";
    
    projects.forEach((project) => {
      const item = document.createElement("div");
      item.className = `project-item ${project.id === currentProjectId ? 'active' : ''}`;
      item.onclick = () => switchToProject(project.id);
      
      const name = document.createElement("span");
      name.className = "project-name";
      name.textContent = project.name;
      
      item.appendChild(name);
      projectList.appendChild(item);
    });
  }

  if (deleteBtn) {
    const canDelete = projects.length > 1;
    deleteBtn.disabled = !canDelete;
    deleteBtn.style.opacity = canDelete ? "1" : "0.3";
    deleteBtn.title = canDelete ? "Slet projekt" : "Du skal have mindst ét projekt";
  }

  updateTopbar();
}

// ===== KNOWLEDGE BASE FUNCTIONS =====

function loadKnowledgeBasesFromStorage() {
  try {
    const stored = localStorage.getItem("konceptlab_knowledge_bases");
    const storedCurrent = localStorage.getItem("konceptlab_current_kb");

    if (stored) {
      knowledgeBases = JSON.parse(stored);
    } else {
      knowledgeBases = [];
      saveKnowledgeBasesToStorage();
    }

    if (storedCurrent && knowledgeBases.find((kb) => kb.id === storedCurrent)) {
      currentKnowledgeBaseId = storedCurrent;
    } else {
      currentKnowledgeBaseId = knowledgeBases[0]?.id || null;
    }
  } catch (error) {
    console.error("Kunne ikke hente kildebanker:", error);
    knowledgeBases = [];
  }
}

function saveKnowledgeBasesToStorage() {
  try {
    localStorage.setItem("konceptlab_knowledge_bases", JSON.stringify(knowledgeBases));
    if (currentKnowledgeBaseId) {
      localStorage.setItem("konceptlab_current_kb", currentKnowledgeBaseId);
    }
  } catch (error) {
    console.error("Kunne ikke gemme kildebanker:", error);
  }
}

function createKnowledgeBase(name) {
  const newKB = {
    id: generateId(),
    name: name,
    description: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  knowledgeBases.push(newKB);
  saveKnowledgeBasesToStorage();

  currentKnowledgeBaseId = newKB.id;
  renderKnowledgeBaseUI();
  renderDocumentList();
}

function switchToKnowledgeBase(kbId) {
  if (!knowledgeBases.find((kb) => kb.id === kbId)) return;

  currentKnowledgeBaseId = kbId;
  saveKnowledgeBasesToStorage();

  renderKnowledgeBaseUI();
  renderDocumentList();
}

function toggleKnowledgeBaseActive(kbId) {
  const index = activeKnowledgeBaseIds.indexOf(kbId);
  if (index > -1) {
    activeKnowledgeBaseIds.splice(index, 1);
  } else {
    activeKnowledgeBaseIds.push(kbId);
  }
  
  const chat = chats.find((c) => c.id === currentChatId);
  if (chat) {
    chat.activeKnowledgeBaseIds = [...activeKnowledgeBaseIds];
    saveChatsToStorage();
  }
  
  renderKnowledgeBaseUI();
  updateTopbar();
}

function deleteKnowledgeBase(kbId) {
  const kb = knowledgeBases.find((k) => k.id === kbId);
  if (!kb) return;

  const docCount = documents.filter((d) => d.knowledgeBaseId === kbId).length;

  openConfirmModal({
    title: "Slet kildebank",
    message: `Slet "${kb.name}"?\n\nDette vil også slette ${docCount} kilde${docCount !== 1 ? 'r' : ''}.`,
    confirmText: "Slet",
    isDanger: true,
    onConfirm: () => {
      documents = documents.filter((d) => d.knowledgeBaseId !== kbId);
      saveDocumentsToStorage();

      activeKnowledgeBaseIds = activeKnowledgeBaseIds.filter((id) => id !== kbId);
      
      knowledgeBases = knowledgeBases.filter((k) => k.id !== kbId);
      saveKnowledgeBasesToStorage();

      if (currentKnowledgeBaseId === kbId) {
        currentKnowledgeBaseId = knowledgeBases[0]?.id || null;
      }

      renderKnowledgeBaseUI();
      renderDocumentList();
      updateTopbar();
    }
  });
}

function renderKnowledgeBaseUI() {
  const knowledgeList = document.getElementById("knowledgeList");
  const info = document.getElementById("knowledgeInfo");

  if (knowledgeList) {
    knowledgeList.innerHTML = "";
    
    if (knowledgeBases.length === 0) {
      knowledgeList.innerHTML = `
        <div class="empty-state-kb">
          <div class="empty-title">Ingen kildebanker endnu</div>
          <div class="empty-hint">Kildebanker kan indeholde pensum, slides, PDF'er og underviser-materiale.</div>
        </div>
      `;
    } else {
      knowledgeBases.forEach((kb) => {
        const item = document.createElement("div");
        const isActive = activeKnowledgeBaseIds.includes(kb.id);
        const isCurrent = kb.id === currentKnowledgeBaseId;
        
        item.className = `knowledge-item ${isCurrent ? 'current' : ''} ${isActive ? 'active' : ''}`;
        
        // Checkbox for active state
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "kb-checkbox";
        checkbox.checked = isActive;
        checkbox.onclick = (e) => {
          e.stopPropagation();
          toggleKnowledgeBaseActive(kb.id);
        };
        
        const name = document.createElement("span");
        name.className = "knowledge-name";
        name.textContent = kb.name;
        
        item.appendChild(checkbox);
        item.appendChild(name);
        
        // Click to select as current (for upload/view)
        item.onclick = (e) => {
          if (e.target !== checkbox) {
            switchToKnowledgeBase(kb.id);
          }
        };
        
        knowledgeList.appendChild(item);
      });
    }
  }

  if (info && currentKnowledgeBaseId) {
    const kb = knowledgeBases.find((k) => k.id === currentKnowledgeBaseId);
    const docCount = documents.filter((d) => d.knowledgeBaseId === currentKnowledgeBaseId).length;
    if (kb) {
      info.textContent = `${kb.name}: ${docCount} kilde${docCount !== 1 ? 'r' : ''}`;
    }
  }
}

// ===== MODEL & MODE FUNCTIONS =====

// Get model info by ID
function getModelInfo(modelId) {
  const model = MODELS.find(m => m.id === modelId);
  return model || MODELS.find(m => m.id === "qwen3:8b"); // fallback
}

// Update UI to reflect current model and mode
function updateModelInfo() {
  const modeIndicator = document.getElementById("modeIndicator");
  const modelIndicator = document.getElementById("modelIndicator");
  const modelSelectEl = document.getElementById("model");
  
  // Ensure selectedModel is valid
  const modelInfo = getModelInfo(selectedModel);
  if (modelInfo && modelSelectEl) {
    modelSelectEl.value = modelInfo.id;
  }
  
  if (modeIndicator && modelIndicator) {
    const modeLabel = activeMode === "deep" ? "Deep Work" : 
                     activeMode === "fast" ? "Fast" :
                     activeMode === "critic" ? "Critic" :
                     activeMode === "writer" ? "Writer" :
                     activeMode === "backup" ? "Backup" : "Deep Work";
    modeIndicator.textContent = modeLabel;
    modelIndicator.textContent = modelInfo ? modelInfo.id : selectedModel;
  }
}

// Set active mode and update model accordingly
function setMode(mode) {
  const modeMap = {
    fast: "qwen3:4b",
    deep: "qwen3:8b",
    critic: "deepseek-r1:8b",
    writer: "gemma3:12b",
    backup: "llama3.2"
  };
  
  activeMode = mode;
  selectedModel = modeMap[mode] || "qwen3:8b";
  
  // Update model dropdown
  const modelSelectEl = document.getElementById("model");
  if (modelSelectEl) {
    modelSelectEl.value = selectedModel;
  }
  
  // Update mode tabs UI
  document.querySelectorAll('.mode-tab').forEach(tab => {
    const tabMode = tab.getAttribute('data-mode');
    tab.classList.toggle('active', tabMode === mode);
  });
  
  updateModelInfo();
}

// Set active preset
function setPreset(presetKey) {
  if (activePreset === presetKey) {
    // Toggle off if already active
    activePreset = null;
  } else {
    activePreset = presetKey;
  }
  
  // Update UI
  document.querySelectorAll('.preset-chip').forEach(chip => {
    const chipPreset = chip.getAttribute('data-preset');
    chip.classList.toggle('active', chipPreset === activePreset);
  });
  
  // Update placeholder
  updateInputPlaceholder();
  
  // Show/hide preset badge
  updatePresetBadge();
}

// Update input placeholder based on active preset
function updateInputPlaceholder() {
  if (!promptInput) return;
  
  if (activePreset) {
    const label = PRESET_LABELS[activePreset];
    promptInput.placeholder = `Skriv projektet eller teksten, ${label} skal arbejde med...`;
  } else {
    promptInput.placeholder = "Skriv en besked...";
  }
}

// Update preset badge above input
function updatePresetBadge() {
  let badge = document.getElementById('activePresetBadge');
  
  if (activePreset) {
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'activePresetBadge';
      badge.className = 'preset-badge';
      
      // Insert before input wrapper
      const inputWrapper = document.querySelector('.input-wrapper');
      if (inputWrapper && inputWrapper.parentNode) {
        inputWrapper.parentNode.insertBefore(badge, inputWrapper);
      }
    }
    
    badge.innerHTML = `
      <span class="preset-badge-label">Værktøj: ${PRESET_LABELS[activePreset]}</span>
      <button class="preset-badge-remove" onclick="setPreset(null)" title="Fjern">×</button>
    `;
  } else if (badge) {
    badge.remove();
  }
}

// Build final prompt with system prompt + preset instruction + user content
function buildFinalPrompt(userContent) {
  let finalPrompt = SYSTEM_PROMPT + "\n\n";
  
  if (activePreset && PRESET_INSTRUCTIONS[activePreset]) {
    finalPrompt += PRESET_INSTRUCTIONS[activePreset] + "\n";
  }
  
  finalPrompt += userContent;
  
  return finalPrompt;
}

// Clean model output (remove thinking tags, etc.)
function cleanModelOutput(text) {
  if (!text) return "";
  
  // Remove <thinking>...</thinking> tags and content
  text = text.replace(/<thinking>[\s\S]*?<\/thinking>/g, '');
  
  // Remove *** patterns (DeepSeek thinking markers)
  text = text.replace(/(\*{3})/g, '');
  
  // Remove [思考开始]...[思考结束] (Chinese thinking markers)
  text = text.replace(/\[思考开始\][\s\S]*?\[思考结束\]/g, '');
  
  // Remove leading/trailing whitespace and empty lines
  text = text.trim();
  text = text.replace(/^\n+/g, '');
  text = text.replace(/\n+$/g, '');
  
  return text;
}

// Hent chats fra localStorage
function loadChatsFromStorage() {
  try {
    const stored = localStorage.getItem("gabriel_ai_chats");
    if (stored) {
      chats = JSON.parse(stored);
    }
  } catch (error) {
    console.error("Kunne ikke hente chats fra localStorage:", error);
    chats = [];
  }
}

// Gem chats til localStorage
function saveChatsToStorage() {
  try {
    localStorage.setItem("gabriel_ai_chats", JSON.stringify(chats));
  } catch (error) {
    console.error("Kunne ikke gemme chats til localStorage:", error);
  }
}

// Generer unik ID
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Formater dato
function formatDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
  } else if (diffDays === 1) {
    return "I går";
  } else if (diffDays < 7) {
    return date.toLocaleDateString("da-DK", { weekday: "short" });
  } else {
    return date.toLocaleDateString("da-DK", { day: "numeric", month: "short" });
  }
}

// Generer titel fra første besked
function generateTitle(messages) {
  const firstUserMessage = messages.find((m) => m.role === "user");
  if (firstUserMessage) {
    const title = firstUserMessage.content.slice(0, 40);
    return title.length < firstUserMessage.content.length ? title + "..." : title;
  }
  return "Ny chat";
}

// Opret ny chat
function createNewChat() {
  const newChat = {
    id: generateId(),
    title: "Ny chat",
    selectedModel: modelSelect.value,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [],
    projectId: currentProjectId,
    activeKnowledgeBaseIds: [...activeKnowledgeBaseIds]
  };

  chats.unshift(newChat);
  saveChatsToStorage();
  currentChatId = newChat.id;
  renderChatList();
  renderMessages();
}

// Skift til eksisterende chat
function switchToChat(chatId) {
  currentChatId = chatId;
  const chat = chats.find((c) => c.id === chatId);
  if (chat) {
    modelSelect.value = chat.selectedModel || "qwen3:8b";
    updateModelInfo();
  }
  renderChatList();
  renderMessages();
}

// Slet chat
function deleteChat(chatId, event) {
  event.stopPropagation();
  if (!confirm("Slet denne chat?")) return;

  chats = chats.filter((c) => c.id !== chatId);
  saveChatsToStorage();

  if (currentChatId === chatId) {
    if (chats.length > 0) {
      switchToChat(chats[0].id);
    } else {
      createNewChat();
    }
  } else {
    renderChatList();
  }
}

// Ryd alle chats
function clearAllChats() {
  if (!confirm("Slet ALLE chats? Dette kan ikke fortrydes.")) return;
  chats = [];
  localStorage.removeItem("gabriel_ai_chats");
  createNewChat();
}

// Render chat liste
function renderChatList() {
  chatList.innerHTML = "";

  // Filtrer chats efter current project
  const projectChats = chats.filter(c => c.projectId === currentProjectId);

  // Show empty state if no chats
  if (projectChats.length === 0) {
    chatList.innerHTML = '<div class="empty-state">Ingen samtaler endnu</div>';
    return;
  }

  projectChats.forEach((chat) => {
    const chatItem = document.createElement("div");
    chatItem.className = `chat-item ${chat.id === currentChatId ? "active" : ""}`;
    chatItem.onclick = () => switchToChat(chat.id);

    const info = document.createElement("div");
    info.className = "chat-item-info";

    const title = document.createElement("span");
    title.className = "chat-item-title";
    title.textContent = chat.title;

    const meta = document.createElement("span");
    meta.className = "chat-item-meta";
    const modelName = chat.selectedModel || "unknown";
    meta.textContent = `${modelName} • ${formatDate(chat.updatedAt || chat.createdAt)}`;

    info.appendChild(title);
    info.appendChild(meta);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "chat-item-delete";
    deleteBtn.innerHTML = "×";
    deleteBtn.title = "Slet chat";
    deleteBtn.onclick = (e) => deleteChat(chat.id, e);

    chatItem.appendChild(info);
    chatItem.appendChild(deleteBtn);
    chatList.appendChild(chatItem);
  });

  // Opdater clear all knap synlighed
  const clearAllBtn = document.getElementById("clearAllBtn");
  if (clearAllBtn) {
    clearAllBtn.style.display = projectChats.length > 0 ? "block" : "none";
  }
}

// ===== DOCUMENT FUNCTIONS =====

// Chunking konfiguration
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;

// Split tekst i chunks
function chunkText(text, documentId) {
  const chunks = [];
  let chunkIndex = 0;
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    const chunkContent = text.slice(start, end);

    chunks.push({
      id: generateId(),
      documentId: documentId,
      chunkIndex: chunkIndex,
      content: chunkContent
    });

    chunkIndex++;

    // Stop hvis vi har nået enden
    if (end >= text.length) break;

    // Flyt start med chunk størrelse minus overlap
    start = end - CHUNK_OVERLAP;
  }

  return chunks;
}

// Hent dokumenter fra localStorage
function loadDocumentsFromStorage() {
  try {
    const stored = localStorage.getItem("gabriel_ai_documents");
    if (stored) {
      documents = JSON.parse(stored);
    }
  } catch (error) {
    console.error("Kunne ikke hente dokumenter fra localStorage:", error);
    documents = [];
  }
}

// Gem dokumenter til localStorage
function saveDocumentsToStorage() {
  try {
    localStorage.setItem("gabriel_ai_documents", JSON.stringify(documents));
  } catch (error) {
    console.error("Kunne ikke gemme dokumenter til localStorage:", error);
  }
}

// ===== MULTI-FILE UPLOAD & DEDUPLICATION =====

// Aktiv upload status
let activeUploads = new Map();

// Opret SHA-256 hash af filindhold
async function createFileHash(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  } catch (error) {
    console.error("Kunne ikke generere fil hash:", error);
    return null;
  }
}

// Få unikt filnavn hvis der er konflikt
function getAvailableFilename(filename, existingDocs) {
  const baseName = filename.replace(/\.[^/.]+$/, "");
  const ext = filename.split(".").pop();
  
  let counter = 2;
  let newFilename = filename;
  
  while (existingDocs.some(d => d.filename === newFilename)) {
    newFilename = `${baseName} (${counter}).${ext}`;
    counter++;
  }
  
  return newFilename;
}

// Tjek om fil er duplikat inden for samme kildebank
async function checkDuplicate(file, contentHash, knowledgeBaseId) {
  const kbDocs = documents.filter(d => d.knowledgeBaseId === knowledgeBaseId);
  
  // Hurtig check: samme filnavn og størrelse
  const quickMatch = kbDocs.find(d => 
    d.filename === file.name && 
    d.originalSize === file.size
  );
  
  if (quickMatch) {
    // Hvis vi har contentHash, lav robust check
    if (contentHash && quickMatch.contentHash) {
      if (quickMatch.contentHash === contentHash) {
        return { isDuplicate: true, existingDoc: quickMatch, reason: "identical" };
      }
      // Samme navn og størrelse, men forskelligt indhold
      return { isDuplicate: false, existingDoc: quickMatch, reason: "different_content" };
    }
    // Ingen hash tilgængelig, antag duplikat
    return { isDuplicate: true, existingDoc: quickMatch, reason: "likely_duplicate" };
  }
  
  // Check for indholds-duplikat (forskelligt navn, samme indhold)
  if (contentHash) {
    const contentMatch = kbDocs.find(d => d.contentHash === contentHash);
    if (contentMatch) {
      return { isDuplicate: true, existingDoc: contentMatch, reason: "identical_content" };
    }
  }
  
  return { isDuplicate: false, existingDoc: null, reason: null };
}

// Vis upload status i UI
function showUploadStatus(message, type = "info") {
  let statusEl = document.getElementById("uploadStatus");
  if (!statusEl) {
    statusEl = document.createElement("div");
    statusEl.id = "uploadStatus";
    statusEl.className = "upload-status";
    const docList = document.getElementById("docList");
    if (docList && docList.parentNode) {
      docList.parentNode.insertBefore(statusEl, docList);
    }
  }
  
  statusEl.textContent = message;
  statusEl.className = `upload-status ${type}`;
  statusEl.style.display = "block";
  
  // Fade out efter 5 sekunder hvis success
  if (type === "success") {
    setTimeout(() => {
      statusEl.style.opacity = "0";
      setTimeout(() => {
        statusEl.style.display = "none";
        statusEl.style.opacity = "1";
      }, 300);
    }, 5000);
  }
}

/** Vent på baggrundbehandling efter upload (parser + embeddings kan tage lang tid) */
async function waitForDocumentProcessing(docId, uploadId, progressCallback) {
  const terminal = new Set(["ready", "error", "ocr_needed"]);
  const statusLabels = {
    processing: "Behandler på serveren…",
    uploaded: "Modtaget…",
    extracting: "Udpakker tekst…",
    chunking: "Opdeler i stykker…",
    embedding: "Laver embeddings (kan tage flere minutter)…",
    ready: "Færdig",
    error: "Fejl",
    ocr_needed: "Kræver OCR"
  };

  for (let i = 0; i < 1800; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const response = await fetch(`/api/documents/${docId}`);
      if (!response.ok) continue;
      const data = await response.json();
      const label = statusLabels[data.status] || data.status;
      progressCallback(uploadId, data.status, label);
      if (terminal.has(data.status)) {
        return data;
      }
    } catch (e) {
      console.warn("Poll dokument:", e);
    }
  }
  throw new Error("Timeout: dokumentet blev ikke færdigbehandlet inden for 30 minutter.");
}

// Upload enkelt fil med deduplication
async function uploadSingleFile(file, uploadId, progressCallback) {
  if (!currentKnowledgeBaseId) {
    throw new Error("Ingen aktiv kildebank");
  }
  
  progressCallback(uploadId, "reading", "Læser fil...");
  
  // Generer content hash
  const contentHash = await createFileHash(file);
  
  progressCallback(uploadId, "checking", "Tjekker duplikat...");
  
  // Tjek for duplikat
  const duplicateCheck = await checkDuplicate(file, contentHash, currentKnowledgeBaseId);
  
  if (duplicateCheck.isDuplicate) {
    return {
      success: false,
      skipped: true,
      filename: file.name,
      reason: duplicateCheck.reason,
      existingDoc: duplicateCheck.existingDoc
    };
  }
  
  // Find unikt filnavn hvis nødvendigt
  let finalFilename = file.name;
  const kbDocs = documents.filter(d => d.knowledgeBaseId === currentKnowledgeBaseId);
  if (kbDocs.some(d => d.filename === file.name)) {
    finalFilename = getAvailableFilename(file.name, kbDocs);
  }
  
  progressCallback(uploadId, "uploading", "Uploader...");
  
  // Opret FormData
  const formData = new FormData();
  formData.append("file", file);
  formData.append("notebookId", currentKnowledgeBaseId);
  
  // Debug: Log what we're sending
  console.log(`Uploading file: ${file.name}, size: ${file.size}, type: ${file.type}`);
  console.log(`KnowledgeBaseId: ${currentKnowledgeBaseId}`);
  
  try {
    const response = await fetch("/api/documents", {
      method: "POST",
      body: formData
    });
    
    console.log(`Response status: ${response.status}, content-type: ${response.headers.get("content-type")}`);
    
    // Tjek om response er JSON (ikke HTML fejlside)
    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.includes("application/json")) {
      const text = await response.text();
      console.error("Server returned non-JSON:", text.substring(0, 500));
      throw new Error(`Server fejl ${response.status}: Forventede JSON, fik ${contentType || "tekst"}. Serveren returnerede muligvis en fejlside.`);
    }
    
    const result = await response.json();
    console.log("Server response:", result);
    
    if (!result.success) {
      console.error("Upload failed:", result.error, result.document);
      throw new Error(result.error || "Upload fejlede - check console for details");
    }

    let effective = result.document;
    if (result.asyncProcessing) {
      effective = await waitForDocumentProcessing(result.document.id, uploadId, progressCallback);
    }

    if (effective.status === "error") {
      throw new Error(effective.error || "Behandling af dokumentet fejlede");
    }

    const chunkCount =
      typeof effective.chunkCount === "number"
        ? effective.chunkCount
        : (effective.chunks && effective.chunks.length) || 0;

    // Tilføj dokument med metadata
    const newDoc = {
      id: effective.id,
      filename: finalFilename,
      originalFilename: file.name,
      fileType: effective.fileType,
      mimeType: effective.mimeType,
      originalSize: file.size,
      contentHash: contentHash,
      status: effective.status,
      error: effective.error,
      chunks: [],
      chunkCount: chunkCount,
      createdAt: effective.createdAt,
      updatedAt: new Date().toISOString(),
      knowledgeBaseId: currentKnowledgeBaseId
    };
    
    documents.unshift(newDoc);
    saveDocumentsToStorage();
    
    // Hent detaljer hvis klar
    if (effective.status === "ready") {
      await fetchDocumentDetails(effective.id);
    }
    
    progressCallback(uploadId, "done", "Tilføjet");
    
    return {
      success: true,
      skipped: false,
      filename: finalFilename,
      document: newDoc
    };
    
  } catch (error) {
    progressCallback(uploadId, "error", `Fejl: ${error.message}`);
    throw error;
  }
}

// Upload flere filer med batch håndtering
async function uploadMultipleFiles(files) {
  if (!currentKnowledgeBaseId) {
    showUploadStatus("Vælg eller opret en kildebank før du uploader filer.", "error");
    return;
  }
  
  if (!files || files.length === 0) return;
  
  // Filtrer duplikater indenfor samme batch
  const seenNames = new Set();
  const uniqueFiles = [];
  const batchDuplicates = [];
  
  for (const file of files) {
    if (seenNames.has(file.name)) {
      batchDuplicates.push(file.name);
    } else {
      seenNames.add(file.name);
      uniqueFiles.push(file);
    }
  }
  
  const totalFiles = uniqueFiles.length;
  let added = 0;
  let skipped = batchDuplicates.length;
  let errors = 0;
  
  showUploadStatus(`Uploader ${totalFiles} fil${totalFiles !== 1 ? "er" : ""}...`, "info");
  
  // Vis midlertidige status items for hver fil
  const uploadStatuses = new Map();
  
  const progressCallback = (uploadId, status, message) => {
    uploadStatuses.set(uploadId, { status, message });
    // Opdater UI med samlet status
    const pending = Array.from(uploadStatuses.values()).filter(s => s.status === "uploading" || s.status === "reading" || s.status === "checking").length;
    showUploadStatus(`Behandler... ${added} tilføjet · ${skipped} sprunget over · ${errors} fejl · ${pending} igang`, "info");
  };
  
  // Processér filer sekventielt for stabilitet
  for (let i = 0; i < uniqueFiles.length; i++) {
    const file = uniqueFiles[i];
    const uploadId = `upload-${Date.now()}-${i}`;
    
    try {
      const result = await uploadSingleFile(file, uploadId, progressCallback);
      
      if (result.skipped) {
        skipped++;
      } else {
        added++;
      }
    } catch (error) {
      errors++;
      console.error(`Fejl ved upload af ${file.name}:`, error);
    }
    
    // Opdater UI efter hver fil
    renderDocumentList();
  }
  
  // Vis endelig opsummering
  const parts = [];
  if (added > 0) parts.push(`${added} tilføjet`);
  if (skipped > 0) parts.push(`${skipped} sprunget over`);
  if (errors > 0) parts.push(`${errors} fejl`);
  
  const summary = parts.join(" · ");
  const type = errors > 0 ? "error" : "success";
  showUploadStatus(summary, type);
  
  // Fuldført
  renderDocumentList();
}

// Upload dokument via backend API (enkelt fil - beholdt for bagudkompatibilitet)
async function uploadDocument(file) {
  if (!currentKnowledgeBaseId) {
    alert("Vælg en kildebank først.");
    return;
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("notebookId", currentKnowledgeBaseId);

  // Create temporary document entry
  const tempDoc = {
    id: `uploading-${Date.now()}`,
    filename: file.name,
    fileType: file.name.split('.').pop().toLowerCase(),
    mimeType: file.type,
    status: 'uploaded',
    chunks: [],
    createdAt: new Date().toISOString(),
    knowledgeBaseId: currentKnowledgeBaseId
  };

  documents.unshift(tempDoc);
  renderDocumentList();

  try {
    const response = await fetch("/api/documents", {
      method: "POST",
      body: formData
    });

    const result = await response.json();

    if (!result.success) {
      throw new Error(result.error || "Upload failed");
    }

    let effective = result.document;
    if (result.asyncProcessing) {
      effective = await waitForDocumentProcessing(
        result.document.id,
        `legacy-upload-${Date.now()}`,
        () => {}
      );
    }

    if (effective.status === "error") {
      throw new Error(effective.error || "Behandling fejlede");
    }

    const chunkCount =
      typeof effective.chunkCount === "number"
        ? effective.chunkCount
        : (effective.chunks && effective.chunks.length) || 0;

    // Remove temp doc and add real one
    documents = documents.filter(d => d.id !== tempDoc.id);
    
    // Add the processed document
    const newDoc = {
      id: effective.id,
      filename: effective.filename,
      fileType: effective.fileType,
      mimeType: effective.mimeType,
      status: effective.status,
      error: effective.error,
      chunks: [], // Will be fetched separately if needed
      chunkCount: chunkCount,
      createdAt: effective.createdAt,
      knowledgeBaseId: effective.notebookId || currentKnowledgeBaseId
    };

    documents.unshift(newDoc);
    saveDocumentsToStorage();
    renderDocumentList();

    // If document is ready, fetch full details including chunks
    if (effective.status === 'ready') {
      await fetchDocumentDetails(effective.id);
    }

    console.log(`Uploaded ${file.name}: ${effective.status}`);

  } catch (error) {
    console.error("Upload error:", error);
    
    // Update temp doc to show error
    const failedDoc = documents.find(d => d.id === tempDoc.id);
    if (failedDoc) {
      failedDoc.status = 'error';
      failedDoc.error = error.message;
      renderDocumentList();
    }

    alert(`Kunne ikke uploade ${file.name}: ${error.message}`);
  }
}

// Fetch full document details including chunks
async function fetchDocumentDetails(docId) {
  try {
    const response = await fetch(`/api/documents/${docId}`);
    if (!response.ok) return;

    const data = await response.json();
    
    // Update local document with full details
    const docIndex = documents.findIndex(d => d.id === docId);
    if (docIndex !== -1) {
      documents[docIndex] = {
        ...documents[docIndex],
        ...data,
        status: data.status,
        chunks: data.chunks || [],
        extractedText: data.extractedText
      };
      saveDocumentsToStorage();
      renderDocumentList();
    }
  } catch (error) {
    console.error("Failed to fetch document details:", error);
  }
}

// Generer embeddings for alle chunks i et dokument (sekventielt)
async function generateEmbeddingsForDocument(docId) {
  const doc = documents.find((d) => d.id === docId);
  if (!doc || !doc.chunks || doc.chunks.length === 0) return;

  // Hvis allerede embedded, spring over
  if (doc.embeddingStatus === "embedded") return;

  doc.embeddingStatus = "embedding";
  doc.embeddingProgress = 0;
  saveDocumentsToStorage();
  renderDocumentList();

  let hasErrors = false;

  for (let i = 0; i < doc.chunks.length; i++) {
    const chunk = doc.chunks[i];

    try {
      const response = await fetch("/api/embed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: chunk.content })
      });

      if (!response.ok) {
        throw new Error(`Embedding fejl for chunk ${i + 1}`);
      }

      const data = await response.json();
      chunk.embedding = data.embedding;

      // Opdater progress
      doc.embeddingProgress = i + 1;
      saveDocumentsToStorage();

      // Opdater UI hvis viewer er åben
      updateEmbeddingProgressUI(docId, i + 1, doc.chunks.length);

    } catch (error) {
      console.error(`Fejl ved embedding af chunk ${i + 1}:`, error);
      hasErrors = true;
    }

    // Lille delay for at undgå at overbelaste
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  // Sæt final status
  if (hasErrors) {
    doc.embeddingStatus = "error";
  } else {
    doc.embeddingStatus = "embedded";
  }

  saveDocumentsToStorage();
  renderDocumentList();
}

// Re-embed et dokument
async function reEmbedDocument(docId) {
  const doc = documents.find((d) => d.id === docId);
  if (!doc) return;

  // Nulstil embeddings
  doc.chunks.forEach(chunk => {
    delete chunk.embedding;
  });
  doc.embeddingStatus = "pending";
  doc.embeddingProgress = 0;

  saveDocumentsToStorage();
  renderDocumentList();

  // Gen-generer embeddings
  await generateEmbeddingsForDocument(docId);
}

// Opdater progress i modal hvis den er åben
function updateEmbeddingProgressUI(docId, current, total) {
  const progressEl = document.getElementById(`embed-progress-${docId}`);
  if (progressEl) {
    progressEl.textContent = `Embedding ${current}/${total} chunks...`;
  }
}

// Slet dokument
function deleteDocument(docId, event) {
  event.stopPropagation();
  if (!confirm("Slet dette dokument?")) return;

  documents = documents.filter((d) => d.id !== docId);
  saveDocumentsToStorage();
  renderDocumentList();
}

// Send dokument til chat
function sendDocumentToChat(docId, chunkIndex = null) {
  const doc = documents.find((d) => d.id === docId);
  if (!doc) return;

  // Hvis chunkIndex er specificeret, send kun den chunk
  if (chunkIndex !== null && doc.chunks && doc.chunks[chunkIndex]) {
    const chunk = doc.chunks[chunkIndex];
    const fullText = `Analyser denne del af dokumentet "${doc.filename}" (chunk ${chunkIndex + 1} af ${doc.chunks.length}):\n\n---\n${chunk.content}\n---`;

    promptInput.value = fullText;
    promptInput.focus();
    promptInput.style.height = "auto";
    promptInput.style.height = promptInput.scrollHeight + "px";
    return;
  }

  // Advar hvis dokumentet er meget langt
  if (doc.content.length > 8000) {
    if (!confirm(`Dokumentet er ${doc.content.length} tegn langt. Det kan være for langt til at sende helt.\n\nVil du sende hele dokumentet alligevel?`)) {
      return;
    }
  }

  const fullText = `Analyser dette dokument "${doc.filename}":\n\n---\n${doc.content}\n---`;

  promptInput.value = fullText;
  promptInput.focus();
  promptInput.style.height = "auto";
  promptInput.style.height = promptInput.scrollHeight + "px";
}

// Kopier chunk til clipboard
async function copyChunkToClipboard(content) {
  try {
    await navigator.clipboard.writeText(content);
    alert("Chunk kopieret til clipboard!");
  } catch (err) {
    alert("Kunne ikke kopiere. Prøv at markere og kopiere manuelt.");
  }
}

// Vis dokument viewer modal
function viewDocument(docId) {
  const doc = documents.find((d) => d.id === docId);
  if (!doc) return;

  // Fjern eksisterende modal hvis den findes
  const existingModal = document.getElementById("docViewerModal");
  if (existingModal) {
    existingModal.remove();
  }

  // Opret modal
  const modal = document.createElement("div");
  modal.id = "docViewerModal";
  modal.className = "doc-viewer-modal";

  const header = document.createElement("div");
  header.className = "doc-viewer-header";

  const title = document.createElement("h3");
  title.textContent = doc.filename;

  const closeBtn = document.createElement("button");
  closeBtn.className = "doc-viewer-close";
  closeBtn.textContent = "×";
  closeBtn.onclick = () => modal.remove();

  header.appendChild(title);
  header.appendChild(closeBtn);

  // Status badge
  const statusBadge = document.createElement("div");
  statusBadge.className = `doc-status-badge ${doc.embeddingStatus || "pending"}`;
  statusBadge.id = `embed-progress-${doc.id}`;

  const statusText = getEmbeddingStatusText(doc);
  statusBadge.textContent = statusText;

  // Stats
  const stats = document.createElement("div");
  stats.className = "doc-viewer-stats";
  stats.innerHTML = `
    <span>📄 ${doc.content.length.toLocaleString()} tegn</span>
    <span>🧩 ${doc.chunks ? doc.chunks.length : 0} chunks</span>
    <span>📝 ${doc.filename.endsWith(".md") ? "Markdown" : "Tekst"}</span>
  `;

  // Actions
  const actions = document.createElement("div");
  actions.className = "doc-viewer-actions";

  const sendAllBtn = document.createElement("button");
  sendAllBtn.className = "doc-viewer-btn primary";
  sendAllBtn.textContent = "Send hele dokumentet til chat";
  sendAllBtn.onclick = () => {
    sendDocumentToChat(doc.id);
    modal.remove();
  };

  // Re-embed knap (hvis embedded eller error)
  const reEmbedBtn = document.createElement("button");
  reEmbedBtn.className = "doc-viewer-btn";
  reEmbedBtn.textContent = doc.embeddingStatus === "embedded" ? "Re-embed" : "Prøv igen";
  reEmbedBtn.onclick = () => {
    reEmbedDocument(doc.id);
    // Opdater knap til at vise embedding...
    reEmbedBtn.textContent = "Embedding...";
    reEmbedBtn.disabled = true;
  };

  actions.appendChild(sendAllBtn);
  if (doc.embeddingStatus !== "embedding") {
    actions.appendChild(reEmbedBtn);
  }

  // Chunks sektion
  const chunksSection = document.createElement("div");
  chunksSection.className = "doc-viewer-chunks";

  const chunksTitle = document.createElement("h4");
  chunksTitle.textContent = "Chunks";
  chunksSection.appendChild(chunksTitle);

  if (doc.chunks && doc.chunks.length > 0) {
    doc.chunks.forEach((chunk, index) => {
      const chunkItem = document.createElement("div");
      chunkItem.className = "chunk-item";

      const chunkHeader = document.createElement("div");
      chunkHeader.className = "chunk-header";

      const chunkLabel = document.createElement("span");
      chunkLabel.className = "chunk-label";
      chunkLabel.textContent = `Chunk ${chunk.chunkIndex + 1} / ${doc.chunks.length}`;

      const chunkStats = document.createElement("span");
      chunkStats.className = "chunk-stats";
      chunkStats.textContent = `${chunk.content.length} tegn`;

      chunkHeader.appendChild(chunkLabel);
      chunkHeader.appendChild(chunkStats);

      const chunkPreview = document.createElement("div");
      chunkPreview.className = "chunk-preview";
      chunkPreview.textContent = chunk.content.slice(0, 200) + (chunk.content.length > 200 ? "..." : "");

      const chunkActions = document.createElement("div");
      chunkActions.className = "chunk-actions";

      const copyBtn = document.createElement("button");
      copyBtn.className = "chunk-btn";
      copyBtn.textContent = "Kopier";
      copyBtn.onclick = () => copyChunkToClipboard(chunk.content);

      const sendChunkBtn = document.createElement("button");
      sendChunkBtn.className = "chunk-btn primary";
      sendChunkBtn.textContent = "Send til chat";
      sendChunkBtn.onclick = () => {
        sendDocumentToChat(doc.id, chunk.chunkIndex);
        modal.remove();
      };

      chunkActions.appendChild(copyBtn);
      chunkActions.appendChild(sendChunkBtn);

      chunkItem.appendChild(chunkHeader);
      chunkItem.appendChild(chunkPreview);
      chunkItem.appendChild(chunkActions);
      chunksSection.appendChild(chunkItem);
    });
  }

  modal.appendChild(header);
  modal.appendChild(statusBadge);
  modal.appendChild(stats);
  modal.appendChild(actions);
  modal.appendChild(chunksSection);

  document.body.appendChild(modal);
}

// Hjælpefunktion til at få status tekst
function getEmbeddingStatusText(doc) {
  switch (doc.embeddingStatus) {
    case "embedding":
      return doc.embeddingProgress > 0
        ? `Embedding ${doc.embeddingProgress}/${doc.chunks.length}...`
        : "Embedding...";
    case "embedded":
      return "✓ Embedded";
    case "error":
      return "⚠ Fejl";
    default:
      return "⏳ Venter...";
  }
}

// Get icon for file type
function getFileIcon(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  const icons = {
    'md': '📝',
    'txt': '📄',
    'pdf': '📕',
    'docx': '📘',
    'doc': '📘',
    'pptx': '📊',
    'ppt': '📊',
    'png': '🖼️',
    'jpg': '🖼️',
    'jpeg': '🖼️',
    'webp': '🖼️'
  };
  return icons[ext] || '📄';
}

// Get document status badge class
function getDocStatusBadgeClass(status) {
  const statusMap = {
    'uploaded': 'processing',
    'extracting': 'processing',
    'extracted': 'processing',
    'chunking': 'processing',
    'embedding': 'processing',
    'ready': 'ready',
    'ocr_needed': 'ocr-needed',
    'error': 'error'
  };
  return statusMap[status] || 'processing';
}

// Get document status text
function getDocStatusText(doc) {
  const statusMap = {
    'uploaded': 'Uploaded',
    'extracting': 'Udtrækker...',
    'extracted': 'Udtrukket',
    'chunking': 'Deler op...',
    'embedding': 'Embeder...',
    'ready': 'Klar',
    'ocr_needed': 'OCR påkrævet',
    'error': 'Fejl'
  };
  
  let text = statusMap[doc.status] || doc.status;
  
  // Show chunk count if ready
  if (doc.status === 'ready' && doc.chunks) {
    text += ` · ${doc.chunks.length} chunks`;
  }
  
  return text;
}

// Render dokument liste
function renderDocumentList() {
  if (!docList) return;

  docList.innerHTML = "";

  // Show current knowledge base name
  const kb = knowledgeBases.find(k => k.id === currentKnowledgeBaseId);
  if (!kb) {
    docList.innerHTML = '<div class="empty-state">Vælg en kildebank for at se kilder</div>';
    return;
  }

  // Filtrer dokumenter efter current knowledge base
  const kbDocs = documents.filter(d => d.knowledgeBaseId === currentKnowledgeBaseId);

  if (kbDocs.length === 0) {
    docList.innerHTML = '<div class="empty-state">Ingen kilder i denne kildebank endnu</div>';
    return;
  }

  kbDocs.forEach((doc) => {
    const docItem = document.createElement("div");
    docItem.className = "doc-item";

    // Header with icon, name, and actions
    const header = document.createElement("div");
    header.className = "doc-item-header";

    const icon = document.createElement("span");
    icon.className = "doc-icon";
    icon.textContent = getFileIcon(doc.filename);

    const name = document.createElement("span");
    name.className = "doc-name";
    name.textContent = doc.filename;

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "doc-action-btn delete";
    deleteBtn.textContent = "×";
    deleteBtn.title = "Slet";
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      deleteDocument(doc.id, e);
    };

    header.appendChild(icon);
    header.appendChild(name);
    header.appendChild(deleteBtn);

    // Meta with status badge
    const meta = document.createElement("div");
    meta.className = "doc-meta";

    const statusBadge = document.createElement("span");
    statusBadge.className = `doc-status-badge ${getDocStatusBadgeClass(doc.status)}`;
    statusBadge.textContent = getDocStatusText(doc);

    meta.appendChild(statusBadge);

    // Add click to view
    docItem.onclick = () => viewDocument(doc.id);

    docItem.appendChild(header);
    docItem.appendChild(meta);
    docList.appendChild(docItem);
  });
}

// Render beskeder i chat
function renderMessages() {
  messages.innerHTML = "";

  const chat = chats.find((c) => c.id === currentChatId);
  if (!chat) return;

  chat.messages.forEach((msg) => {
    const wrapper = document.createElement("div");
    wrapper.className = `message-wrapper ${msg.role}`;

    // Model label for assistant beskeder
    if (msg.role === "assistant" && msg.model) {
      const modelLabel = document.createElement("div");
      modelLabel.className = "message-model-label";
      modelLabel.textContent = msg.model;
      wrapper.appendChild(modelLabel);
    }

    const div = document.createElement("div");
    div.className = `message ${msg.role}`;
    div.textContent = msg.content;
    wrapper.appendChild(div);

    // Source cards for assistant beskeder med sources
    if (msg.role === "assistant" && msg.sources && msg.sources.length > 0) {
      renderMessageSourceCards(wrapper, msg.sources);
    }

    messages.appendChild(wrapper);
  });

  messages.scrollTop = messages.scrollHeight;
}

// Export chat as markdown file
function exportCurrentChat() {
  const chat = chats.find((c) => c.id === currentChatId);
  if (!chat || chat.messages.length === 0) {
    alert("Ingen chat at eksportere.");
    return;
  }

  const workspace = workspaces.find((w) => w.id === chat.workspaceId);
  const workspaceName = workspace ? workspace.name : "Unknown";

  // Build markdown content
  let md = `# ${chat.title}\n\n`;
  md += `**Workspace:** ${workspaceName}\n`;
  md += `**Model:** ${chat.selectedModel || "unknown"}\n`;
  md += `**Created:** ${formatDateTime(chat.createdAt)}\n`;
  md += `**Updated:** ${formatDateTime(chat.updatedAt)}\n\n`;
  md += `---\n\n`;

  // Add messages
  chat.messages.forEach((msg) => {
    if (msg.role === "user") {
      md += `## User\n\n${msg.content}\n\n`;
    } else if (msg.role === "assistant") {
      md += `## Assistant\n\n${msg.content}\n\n`;

      // Add sources if present
      if (msg.sources && msg.sources.length > 0) {
        md += `### Sources\n\n`;
        msg.sources.forEach((source, index) => {
          const similarity = (source.similarity * 100).toFixed(1);
          md += `${index + 1}. **${source.filename}**, chunk ${source.chunkIndex + 1} (${similarity}% match)\n`;
          md += `   > ${source.content.slice(0, 200)}${source.content.length > 200 ? "..." : ""}\n\n`;
        });
        md += `\n`;
      }
    }
  });

  // Generate filename
  const safeTitle = chat.title.replace(/[^a-z0-9\u00e6\u00f8\u00e5\u00c6\u00d8\u00c5\-]/gi, "_").substring(0, 50);
  const filename = `${safeTitle}_${formatDateFile(chat.createdAt)}.md`;

  // Create blob and download
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

// Helper: Format date for display
function formatDateTime(dateString) {
  if (!dateString) return "Unknown";
  const date = new Date(dateString);
  return date.toLocaleString("da-DK", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Helper: Format date for filename
function formatDateFile(dateString) {
  if (!dateString) return "unknown";
  const date = new Date(dateString);
  return date.toISOString().split("T")[0];
}

// ===== MODE FUNCTIONS =====

function setWorkMode(modeKey, modelKey = null) {
  const workMode = WORK_MODES[modeKey];
  if (!workMode) return;

  currentWorkMode = modeKey;

  // Opdater model dropdown til work mode's model (hvis angivet)
  if (modelKey) {
    modelSelect.value = modelKey;
  } else {
    modelSelect.value = workMode.model;
  }
  updateModelInfo();

  // Opdater UI
  renderWorkModeTabs();

  // Opdater nuværende chat
  const chat = chats.find((c) => c.id === currentChatId);
  if (chat) {
    chat.workMode = modeKey;
    chat.selectedModel = modelSelect.value;
    saveChatsToStorage();
    renderChatList();
  }
}

function renderWorkModeTabs() {
  document.querySelectorAll('.mode-tab').forEach((tab) => {
    const tabMode = tab.getAttribute('data-mode');
    tab.classList.toggle('active', tabMode === currentWorkMode);
  });
}

// ===== EVENT HANDLERS =====

newChatBtn.addEventListener("click", createNewChat);

// Clear all chats
document.getElementById("clearAllBtn")?.addEventListener("click", clearAllChats);

// Export chat button
document.getElementById("exportChatBtn")?.addEventListener("click", exportCurrentChat);

// Mode tab clicks
document.querySelectorAll('.mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const mode = tab.getAttribute('data-mode');
    setMode(mode);
  });
});

// Preset chip clicks
document.querySelectorAll('.preset-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const presetKey = chip.getAttribute('data-preset');
    setPreset(presetKey);
    promptInput.focus();
  });
});

modelSelect.addEventListener("change", () => {
  selectedModel = modelSelect.value;
  // Update activeMode based on selected model
  const modelInfo = getModelInfo(selectedModel);
  if (modelInfo) {
    activeMode = modelInfo.mode;
    // Update mode tabs
    document.querySelectorAll('.mode-tab').forEach(tab => {
      const tabMode = tab.getAttribute('data-mode');
      tab.classList.toggle('active', tabMode === activeMode);
    });
  }
  updateModelInfo();
  const chat = chats.find((c) => c.id === currentChatId);
  if (chat) {
    chat.model = selectedModel;
    saveChatsToStorage();
    renderChatList();
  }
});

// Document upload - multiple files
docUpload?.addEventListener("change", async (event) => {
  const files = Array.from(event.target.files);
  if (files.length > 0) {
    await uploadMultipleFiles(files);
  }
  // Reset input så samme fil kan vælges igen
  event.target.value = "";
});

// ===== PROJECT & KNOWLEDGE BASE EVENT LISTENERS =====

// New project button - using custom modal
document.getElementById("newProjectBtn")?.addEventListener("click", () => {
  openTextModal({
    title: "Nyt projekt",
    label: "Projektnavn",
    placeholder: "fx Glyptoteket, Portfolio, Eksamen...",
    confirmText: "Opret",
    cancelText: "Annuller",
    onConfirm: (name) => {
      createProject(name);
    }
  });
});

// Delete project button
document.getElementById("deleteProjectBtn")?.addEventListener("click", () => {
  if (currentProjectId) {
    deleteProject(currentProjectId);
  }
});

// New knowledge base button - using custom modal
document.getElementById("newKnowledgeBtn")?.addEventListener("click", () => {
  openTextModal({
    title: "Ny kildebank",
    label: "Kildebank navn",
    placeholder: "fx DKV Pensum, UX-metoder, Slides...",
    confirmText: "Opret",
    cancelText: "Annuller",
    onConfirm: (name) => {
      createKnowledgeBase(name);
    }
  });
});

// ===== SIMILARITY SEARCH & RAG =====

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Få embedding for en tekst
async function getEmbedding(text) {
  const response = await fetch("/api/embed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text })
  });

  if (!response.ok) {
    throw new Error("Kunne ikke generere embedding");
  }

  const data = await response.json();
  return data.embedding;
}

// Find top N mest relevante chunks
async function findRelevantChunks(question, topN = 5) {
  // Tjek om der er nogen embedded dokumenter
  const embeddedDocs = documents.filter(
    (doc) => doc.embeddingStatus === "embedded" && doc.chunks
  );

  if (embeddedDocs.length === 0) {
    return { chunks: [], error: "Ingen embedded dokumenter fundet. Upload og embed dokumenter først." };
  }

  // Generer embedding for spørgsmålet
  let questionEmbedding;
  try {
    questionEmbedding = await getEmbedding(question);
  } catch (error) {
    return { chunks: [], error: "Kunne ikke generere embedding for spørgsmålet." };
  }

  // Saml alle chunks med deres dokument info
  const allChunks = [];
  embeddedDocs.forEach((doc) => {
    doc.chunks.forEach((chunk) => {
      if (chunk.embedding) {
        allChunks.push({
          ...chunk,
          filename: doc.filename,
          similarity: cosineSimilarity(questionEmbedding, chunk.embedding)
        });
      }
    });
  });

  // Sortér efter similarity (højest først)
  allChunks.sort((a, b) => b.similarity - a.similarity);

  // Returnér top N
  return { chunks: allChunks.slice(0, topN), error: null };
}

// Byg RAG prompt med kilder
function buildRAGPrompt(question, relevantChunks) {
  let prompt = `Du er en lokal studie- og konceptudviklingsassistent.

Du arbejder i en aktiv notesbog med brugerens egne kilder.
Dine svar skal være kildeprioriterede.

Prioritet:
1. Brug først de relevante kilder fra notesbogen.
2. Brug derefter samtalekontekst fra samme notesbog.
3. Supplér med generel faglig viden, hvis det giver mening.

Regler:
- Skeln tydeligt mellem "Ud fra dine noter" og "Min supplerende vurdering".
- Opfind aldrig kildebelæg.
- Hvis kilderne ikke indeholder nok information, sig det tydeligt.
- Brug gerne fagbegreber fra UX, konceptudvikling og strategisk kommunikation.
- Svar på dansk, medmindre brugeren beder om andet.
- Vær direkte og konkret.

Formatér svaret sådan:

## Ud fra dine noter
...

## Supplerende vurdering
...

## Hvad du bør validere
...

KILDER FRA NOTESBOGEN:
`;

  relevantChunks.forEach((chunk, index) => {
    prompt += `[${index + 1}] ${chunk.filename}, chunk ${chunk.chunkIndex + 1}:
${chunk.content}

`;
  });

  prompt += `SPØRGSMÅL:
${question}

SVAR:`;

  return prompt;
}

// Render source cards under assistant besked
function renderSourceCards(container, chunks) {
  if (!chunks || chunks.length === 0) return;

  const sourcesContainer = document.createElement("div");
  sourcesContainer.className = "source-cards-container";

  const sourcesTitle = document.createElement("div");
  sourcesTitle.className = "sources-title";
  sourcesTitle.textContent = "Kilder:";
  sourcesContainer.appendChild(sourcesTitle);

  const cardsWrapper = document.createElement("div");
  cardsWrapper.className = "source-cards-wrapper";

  chunks.forEach((chunk, index) => {
    const card = document.createElement("div");
    card.className = "source-card";
    card.innerHTML = `
      <div class="source-card-header">
        <span class="source-card-number">[${index + 1}]</span>
        <span class="source-card-filename">${chunk.filename}</span>
      </div>
      <div class="source-card-chunk">chunk ${chunk.chunkIndex + 1}</div>
      <div class="source-card-preview">${chunk.content.slice(0, 80)}${chunk.content.length > 80 ? "..." : ""}</div>
      <div class="source-card-similarity">${(chunk.similarity * 100).toFixed(1)}% match</div>
    `;
    cardsWrapper.appendChild(card);
  });

  sourcesContainer.appendChild(cardsWrapper);
  container.appendChild(sourcesContainer);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isLoading) return;

  const userContent = promptInput.value.trim();
  
  // Check if preset is active but user hasn't written anything
  if (activePreset && !userContent) {
    alert("Skriv først det indhold, værktøjet skal arbejde med.");
    promptInput.focus();
    return;
  }

  // Build final prompt with system prompt + preset instruction + user content
  const finalPrompt = buildFinalPrompt(userContent);
  
  // Get current model (fallback to qwen3:8b if invalid)
  let model = selectedModel;
  const validModels = ["qwen3:8b", "qwen3:4b", "gemma3:12b", "deepseek-r1:8b", "llama3.2"];
  if (!validModels.includes(model)) {
    model = "qwen3:8b";
    selectedModel = "qwen3:8b";
  }

  setLoadingState(true);

  // Add user message to UI (show only user content, not full prompt)
  addMessageToChat(userContent, "user", null, null, activePreset);
  addMessage(userContent, "user");
  
  // Clear input and reset preset
  promptInput.value = "";
  promptInput.style.height = "auto";
  const usedPreset = activePreset;
  activePreset = null;
  updatePresetBadge();
  document.querySelectorAll('.preset-chip').forEach(chip => {
    chip.classList.remove('active');
  });

  const loadingMessage = addMessage("", "assistant", null, true);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message: finalPrompt, model })
    });

    const data = await response.json();

    loadingMessage.remove();

    if (data.error) {
      addMessage(data.error, "assistant", null, false, true);
      addMessageToChat(data.error, "assistant");
      setLoadingState(false);
      return;
    }

    // Clean the model output before displaying
    const cleanedReply = cleanModelOutput(data.reply);
    
    addMessage(cleanedReply, "assistant", model);
    addMessageToChat(cleanedReply, "assistant", model);
  } catch (error) {
    loadingMessage.remove();
    const errorMsg = "Noget gik galt. Tjek om serveren og Ollama kører.";
    addMessage(errorMsg, "assistant", null, false, true);
    addMessageToChat(errorMsg, "assistant");
  }

  setLoadingState(false);
});

promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

// Tilføj besked til chat historik (localStorage)
function addMessageToChat(content, role, model = null, sources = null) {
  const chat = chats.find((c) => c.id === currentChatId);
  if (!chat) return;

  const message = {
    role: role,
    content: content,
    timestamp: new Date().toISOString()
  };

  if (model) {
    message.model = model;
  }

  if (sources) {
    message.sources = sources;
  }

  chat.messages.push(message);
  chat.updatedAt = new Date().toISOString();

  // Opdater titel hvis det er første besked
  if (chat.messages.length === 1 && role === "user") {
    chat.title = generateTitle(chat.messages);
  }

  saveChatsToStorage();
}

// Hjælpefunktion til at tilføje besked til DOM
function addMessage(content, role, model = null, isLoading = false, isError = false) {
  // Opret message container
  const messageDiv = document.createElement("div");
  messageDiv.className = `message ${role} ${isLoading ? "loading" : ""} ${isError ? "error" : ""}`;

  // Opret content div
  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";

  if (isLoading) {
    contentDiv.innerHTML = "<em>Tænker...</em>";
  } else {
    contentDiv.textContent = content;
  }

  messageDiv.appendChild(contentDiv);
  messages.appendChild(messageDiv);
  messages.scrollTop = messages.scrollHeight;
  return messageDiv;
}

// ===== INIT =====

async function loadModels() {
  try {
    const response = await fetch("/api/models");
    const data = await response.json();

    availableModels = data.chatModels;

    modelSelect.innerHTML = "";
    data.chatModels.forEach((model) => {
      const option = document.createElement("option");
      option.value = model.id;
      option.textContent = `${model.name} · ${model.mode}`;
      if (model.id === data.defaultModel) {
        option.selected = true;
      }
      modelSelect.appendChild(option);
    });

    updateModelInfo();
  } catch (error) {
    console.error("Kunne ikke hente modeller:", error);
  }
}

async function init() {
  // Load old workspaces først (for migration)
  loadWorkspacesFromStorage();
  
  // Load chats and documents
  loadChatsFromStorage();
  loadDocumentsFromStorage();

  // Migrate old data to new structure
  migrateExistingData();
  
  // Load new data structures (projects and knowledge bases)
  loadProjectsFromStorage();
  loadKnowledgeBasesFromStorage();

  // Initialize model dropdown
  modelSelect.innerHTML = "";
  MODELS.forEach((model) => {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.label;
    if (model.id === selectedModel) {
      option.selected = true;
    }
    modelSelect.appendChild(option);
  });

  // Setup mode tabs
  setMode(activeMode);

  // Render new UI components
  renderProjectUI();
  renderKnowledgeBaseUI();
  renderDocumentList();
  updateTopbar();

  if (chats.length === 0) {
    createNewChat();
  } else {
    // Find første chat i current project
    const projectChats = chats.filter(c => c.projectId === currentProjectId);
    if (projectChats.length > 0) {
      currentChatId = projectChats[0].id;
      const chat = projectChats[0];
      // Restore active knowledge bases from chat
      if (chat.activeKnowledgeBaseIds) {
        activeKnowledgeBaseIds = [...chat.activeKnowledgeBaseIds];
      }
      // Restore model from chat if valid
      if (chat.selectedModel) {
        const modelInfo = getModelInfo(chat.selectedModel);
        if (modelInfo) {
          selectedModel = chat.selectedModel;
          activeMode = modelInfo.mode;
          setMode(activeMode);
        }
      }
    } else {
      createNewChat();
    }
    updateModelInfo();
    renderChatList();
    renderMessages();
  }
}

init();