// Destructure globals provided by CDNs
const { useState, useEffect, useRef, useCallback } = React;
const { 
  Book, Settings, Moon, Sun, Type, List, X, Upload, 
  Library, Highlighter, Sparkles, ChevronLeft, ChevronRight,
  Maximize2, Minimize2, Trash2, Bookmark
} = lucideReact;

/**
 * UTILITIES: IndexedDB Wrapper for Persistence
 */
const DB_NAME = 'EpubReaderDB';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const STORE_PROGRESS = 'progress';

const dbService = {
  db: null,
  async connect() {
    if (this.db) return this.db;
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = (e) => reject(e);
      request.onsuccess = (e) => {
        this.db = e.target.result;
        resolve(this.db);
      };
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_BOOKS)) {
          db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
          db.createObjectStore(STORE_PROGRESS, { keyPath: 'bookId' });
        }
      };
    });
  },
  async addBook(file) {
    await this.connect();
    const id = `${file.name}-${file.size}`;
    const bookData = {
      id,
      name: file.name,
      type: file.type,
      data: file,
      addedAt: new Date().toISOString()
    };
    
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([STORE_BOOKS], 'readwrite');
      const store = tx.objectStore(STORE_BOOKS);
      const req = store.put(bookData);
      req.onsuccess = () => resolve(bookData);
      req.onerror = () => reject(req.error);
    });
  },
  async getAllBooks() {
    await this.connect();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([STORE_BOOKS], 'readonly');
      const store = tx.objectStore(STORE_BOOKS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async saveProgress(bookId, cfi, highlights = []) {
    await this.connect();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([STORE_PROGRESS], 'readwrite');
      const store = tx.objectStore(STORE_PROGRESS);
      const req = store.put({ bookId, cfi, highlights, lastRead: new Date().toISOString() });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },
  async getProgress(bookId) {
    await this.connect();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([STORE_PROGRESS], 'readonly');
      const store = tx.objectStore(STORE_PROGRESS);
      const req = store.get(bookId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async deleteBook(bookId) {
    await this.connect();
    return new Promise((resolve, reject) => {
        const tx = this.db.transaction([STORE_BOOKS, STORE_PROGRESS], 'readwrite');
        tx.objectStore(STORE_BOOKS).delete(bookId);
        tx.objectStore(STORE_PROGRESS).delete(bookId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
  }
};

/**
 * COMPONENT: File Upload Zone
 */
const FileUpload = ({ onUpload }) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type === "application/epub+zip" || file.name.endsWith('.epub')) {
        onUpload(file);
      } else {
        alert("Please upload a valid .epub file");
      }
    }
  }, [onUpload]);

  return (
    <div 
      className={`relative h-64 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-all duration-300 ${isDragging ? 'border-blue-500 bg-blue-50/10' : 'border-slate-300 dark:border-slate-700 hover:border-blue-400'}`}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <input 
        type="file" 
        accept=".epub"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        onChange={(e) => e.target.files[0] && onUpload(e.target.files[0])}
      />
      <div className="bg-blue-100 dark:bg-blue-900/30 p-4 rounded-full mb-4">
        <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400" />
      </div>
      <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100 mb-1">Upload EPUB</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400">Drag & drop or click to browse</p>
    </div>
  );
};

/**
 * COMPONENT: Library View
 */
const LibraryView = ({ books, onSelectBook, onDeleteBook, onUpload }) => {
  return (
    <div className="max-w-6xl mx-auto p-6">
      <header className="flex justify-between items-center mb-10">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
            <Library className="w-8 h-8 text-blue-600" />
            My Library
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2">Resume reading or add new books to your collection.</p>
        </div>
      </header>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-12">
        <div className="col-span-1">
          <FileUpload onUpload={onUpload} />
        </div>

        {books.map((book) => (
          <div 
            key={book.id}
            className="group relative bg-white dark:bg-slate-800 rounded-xl shadow-sm hover:shadow-xl border border-slate-200 dark:border-slate-700 transition-all duration-300 overflow-hidden flex flex-col"
          >
            <div 
              onClick={() => onSelectBook(book)}
              className="h-40 bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center cursor-pointer relative overflow-hidden"
            >
              <Book className="w-16 h-16 text-white opacity-80 transform group-hover:scale-110 transition-transform duration-500" />
              <div className="absolute bottom-0 left-0 w-full h-1 bg-white/20">
                <div className="h-full bg-yellow-400 w-1/3"></div> 
              </div>
            </div>
            
            <div className="p-4 flex-1 flex flex-col">
              <h3 className="font-semibold text-lg text-slate-900 dark:text-slate-100 truncate mb-1" title={book.name}>
                {book.name.replace('.epub', '')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Added {new Date(book.addedAt).toLocaleDateString()}
              </p>
              
              <div className="mt-auto flex justify-between items-center pt-4 border-t border-slate-100 dark:border-slate-700">
                <button 
                  onClick={() => onSelectBook(book)}
                  className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700"
                >
                  Read Now
                </button>
                <button 
                  onClick={(e) => { e.stopPropagation(); onDeleteBook(book.id); }}
                  className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * COMPONENT: Reader
 */
const Reader = ({ bookData, onExit }) => {
  const viewerRef = useRef(null);
  const bookRef = useRef(null);
  const renditionRef = useRef(null);
  
  const [isReady, setIsReady] = useState(false);
  const [toc, setToc] = useState([]);
  const [showSidebar, setShowSidebar] = useState(true);
  const [theme, setTheme] = useState('light');
  const [fontSize, setFontSize] = useState(100);
  const [zenMode, setZenMode] = useState(false);
  const [summary, setSummary] = useState(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [highlights, setHighlights] = useState([]);
  
  const [turnDirection, setTurnDirection] = useState(null);

  const themes = {
    light: { body: { color: '#000000', background: '#ffffff' } },
    dark: { body: { color: '#e2e8f0', background: '#1e293b' } },
    sepia: { body: { color: '#5f4b32', background: '#f6f1d1' } },
    cyber: { body: { color: '#00ff00', background: '#000000' } }
  };

  useEffect(() => {
    if (!bookData || !window.ePub) return;

    const book = window.ePub(bookData.data);
    bookRef.current = book;

    const rendition = book.renderTo(viewerRef.current, {
      width: '100%',
      height: '100%',
      flow: 'paginated',
      manager: 'default',
    });
    renditionRef.current = rendition;

    const initBook = async () => {
      const savedProgress = await dbService.getProgress(bookData.id);
      if (savedProgress?.cfi) {
        await rendition.display(savedProgress.cfi);
        setHighlights(savedProgress.highlights || []);
      } else {
        await rendition.display();
      }

      const navigation = await book.loaded.navigation;
      setToc(navigation.toc);
      
      setIsReady(true);
      applyTheme(theme);
      applyFontSize(fontSize);
    };

    initBook();

    rendition.on('relocated', (location) => {
      const cfi = location.start.cfi;
      dbService.saveProgress(bookData.id, cfi, highlights);
    });

    rendition.on('selected', (cfiRange, contents) => {
      rendition.annotations.add('highlight', cfiRange, {}, (e) => {
        console.log('highlight clicked', e.target);
      });
      contents.window.getSelection().removeAllRanges();
      
      setHighlights(prev => {
        const newHighlights = [...prev, { cfi: cfiRange, date: new Date().toISOString() }];
        dbService.saveProgress(bookData.id, rendition.location.start.cfi, newHighlights);
        return newHighlights;
      });
    });

    return () => {
      if (bookRef.current) {
        bookRef.current.destroy();
      }
    };
  }, [bookData]);

  const applyTheme = (newTheme) => {
    if (!renditionRef.current) return;
    const rules = themes[newTheme];
    renditionRef.current.themes.register(newTheme, rules);
    renditionRef.current.themes.select(newTheme);
    setTheme(newTheme);
  };

  const applyFontSize = (size) => {
    if (!renditionRef.current) return;
    renditionRef.current.themes.fontSize(`${size}%`);
    setFontSize(size);
  };

  const prevPage = async () => {
    if (renditionRef.current) {
      setTurnDirection('prev');
      await new Promise(r => setTimeout(r, 50)); 
      await renditionRef.current.prev();
      setTimeout(() => setTurnDirection(null), 400);
    }
  };

  const nextPage = async () => {
    if (renditionRef.current) {
      setTurnDirection('next');
      await new Promise(r => setTimeout(r, 50));
      await renditionRef.current.next();
      setTimeout(() => setTurnDirection(null), 400);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft') prevPage();
      if (e.key === 'ArrowRight') nextPage();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSummarize = () => {
    setIsSummarizing(true);
    setSummary(null);
    setTimeout(() => {
      setSummary([
        "The protagonist faces a pivotal dilemma regarding the artifact found in the previous chapter.",
        "A mysterious stranger introduces a new conflict that threatens the group's safety.",
        "The chapter concludes with a revelation about the true nature of the city's government."
      ]);
      setIsSummarizing(false);
    }, 2000);
  };

  const themeClasses = {
    light: 'bg-white text-slate-900',
    dark: 'bg-slate-900 text-slate-200',
    sepia: 'bg-[#f6f1d1] text-[#5f4b32]',
    cyber: 'bg-black text-green-500'
  };

  return (
    <div className={`h-screen w-screen flex flex-col overflow-hidden ${themeClasses[theme]}`}>
      
      {!zenMode && (
        <header className="h-14 border-b border-black/10 dark:border-white/10 flex items-center justify-between px-4 shrink-0 z-30 bg-inherit">
          <div className="flex items-center gap-4">
            <button onClick={onExit} className="p-2 hover:bg-black/5 rounded-full">
              <X className="w-5 h-5" />
            </button>
            <button onClick={() => setShowSidebar(!showSidebar)} className="p-2 hover:bg-black/5 rounded-full lg:hidden">
              <List className="w-5 h-5" />
            </button>
            <span className="font-semibold truncate max-w-[200px] hidden md:block">{bookData.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 rounded-lg p-1 mr-2">
               <button onClick={() => applyFontSize(Math.max(80, fontSize - 10))} className="p-1 hover:bg-black/10 rounded">
                 <span className="text-xs">A-</span>
               </button>
               <span className="text-xs w-8 text-center">{fontSize}%</span>
               <button onClick={() => applyFontSize(Math.min(200, fontSize + 10))} className="p-1 hover:bg-black/10 rounded">
                 <span className="text-sm">A+</span>
               </button>
            </div>

            <button 
              onClick={handleSummarize}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-full transition-colors shadow-sm"
            >
              <Sparkles className="w-3 h-3" />
              Summarize
            </button>
            
            <div className="h-6 w-px bg-black/10 dark:bg-white/10 mx-2"></div>
            
            <button onClick={() => setZenMode(true)} className="p-2 hover:bg-black/5 rounded-full" title="Zen Mode">
              <Maximize2 className="w-5 h-5" />
            </button>
          </div>
        </header>
      )}

      <div className="flex-1 flex overflow-hidden relative">
        
        {!zenMode && (
          <aside className={`${showSidebar ? 'w-72 translate-x-0' : 'w-0 -translate-x-full'} transition-all duration-300 border-r border-black/10 dark:border-white/10 flex flex-col bg-inherit absolute z-20 h-full lg:relative shadow-xl lg:shadow-none`}>
            <div className="p-4 border-b border-black/10 dark:border-white/10 flex justify-between items-center">
              <span className="font-bold text-sm uppercase tracking-wider opacity-70">Chapters</span>
              <button onClick={() => setShowSidebar(false)} className="lg:hidden p-1"><X className="w-4 h-4"/></button>
            </div>
            <div className="overflow-y-auto flex-1 p-2">
              {toc.length === 0 ? (
                <div className="p-4 text-center opacity-50 text-sm">Parsing chapters...</div>
              ) : (
                toc.map((chapter, idx) => (
                  <button 
                    key={idx}
                    onClick={() => {
                      renditionRef.current.display(chapter.href);
                      if (window.innerWidth < 1024) setShowSidebar(false);
                    }}
                    className="w-full text-left p-3 text-sm rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors truncate"
                  >
                    {chapter.label.trim()}
                  </button>
                ))
              )}
            </div>
            
            <div className="p-4 border-t border-black/10 dark:border-white/10">
              <div className="grid grid-cols-4 gap-2">
                {Object.keys(themes).map((t) => (
                  <button 
                    key={t}
                    onClick={() => applyTheme(t)}
                    className={`w-full h-8 rounded-full border border-black/20 ${t === theme ? 'ring-2 ring-indigo-500' : ''}`}
                    style={{ background: themes[t].body.background }}
                    title={t}
                  />
                ))}
              </div>
            </div>
          </aside>
        )}

        <main className="flex-1 relative flex flex-col h-full overflow-hidden book-container-3d">
          {(isSummarizing || summary) && (
             <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-30 w-11/12 max-w-lg bg-white/95 dark:bg-slate-800/95 backdrop-blur shadow-2xl rounded-xl border border-indigo-100 dark:border-indigo-900 p-6">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> AI Summary
                  </h3>
                  <button onClick={() => setSummary(null)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4"/></button>
                </div>
                {isSummarizing ? (
                  <div className="space-y-2 animate-pulse">
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4"></div>
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-5/6"></div>
                  </div>
                ) : (
                  <ul className="list-disc pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {summary.map((point, i) => <li key={i}>{point}</li>)}
                  </ul>
                )}
             </div>
          )}

          <div className="flex-1 relative">
             <div 
               className={`book-viewer-wrapper ${turnDirection === 'next' ? 'turn-next' : ''} ${turnDirection === 'prev' ? 'turn-prev' : ''}`}
             >
                <div className="book-spine-shadow hidden lg:block"></div>

                <div id="viewer" ref={viewerRef} className="w-full h-full shadow-inner bg-inherit" />
             </div>

             {!isReady && (
               <div className="absolute inset-0 flex items-center justify-center bg-inherit z-10">
                 <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
               </div>
             )}
             
             {zenMode && (
               <button 
                onClick={() => setZenMode(false)}
                className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 rounded-full text-white transition-colors z-50"
              >
                <Minimize2 className="w-6 h-6" />
              </button>
             )}
          </div>

          <div className={`h-16 flex items-center justify-between px-6 shrink-0 border-t border-black/5 dark:border-white/5 ${zenMode ? 'hidden' : ''} z-30 bg-inherit`}>
             <button onClick={prevPage} className="flex items-center gap-2 px-4 py-2 hover:bg-black/5 rounded-lg transition-colors">
               <ChevronLeft className="w-5 h-5" /> Previous
             </button>
             <span className="text-xs opacity-50 font-mono">
                {isReady ? 'Reading' : 'Loading...'}
             </span>
             <button onClick={nextPage} className="flex items-center gap-2 px-4 py-2 hover:bg-black/5 rounded-lg transition-colors">
               Next <ChevronRight className="w-5 h-5" />
             </button>
          </div>
        </main>
      </div>
    </div>
  );
};

/**
 * MAIN APP COMPONENT
 */
const App = () => {
  const [view, setView] = useState('library');
  const [books, setBooks] = useState([]);
  const [currentBook, setCurrentBook] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check if epub is loaded globally
  const [engineReady, setEngineReady] = useState(false);
  useEffect(() => {
    if (window.ePub) setEngineReady(true);
    else {
        const check = setInterval(() => {
            if(window.ePub) {
                setEngineReady(true);
                clearInterval(check);
            }
        }, 500);
    }
  }, []);

  useEffect(() => {
    const loadLibrary = async () => {
      try {
        const storedBooks = await dbService.getAllBooks();
        setBooks(storedBooks);
      } catch (err) {
        console.error("Failed to load library", err);
      } finally {
        setLoading(false);
      }
    };
    loadLibrary();
  }, []);

  const handleUpload = async (file) => {
    setLoading(true);
    try {
      const newBook = await dbService.addBook(file);
      setBooks(prev => [...prev, newBook]);
      setCurrentBook(newBook);
      setView('reader');
    } catch (err) {
      console.error("Upload failed", err);
      alert("Failed to save book. Browser storage might be full.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this book?')) return;
    try {
      await dbService.deleteBook(id);
      setBooks(prev => prev.filter(b => b.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  if (!engineReady) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-600">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
        <p>Loading Reading Engine...</p>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100 font-sans">
      {view === 'library' && (
        <LibraryView 
          books={books} 
          onSelectBook={(book) => { setCurrentBook(book); setView('reader'); }}
          onDeleteBook={handleDelete}
          onUpload={handleUpload}
        />
      )}
      
      {view === 'reader' && currentBook && (
        <Reader 
          bookData={currentBook} 
          onExit={() => { setView('library'); setCurrentBook(null); }}
        />
      )}
    </div>
  );
};

// Render
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);