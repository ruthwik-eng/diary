// src/pages/DiaryHome.jsx
// The core writing surface of the diary as a physical book.
//
// Key details:
//   • Integrates the vanilla 'page-flip' library directly to ensure React 19 compatibility
//   • Renders a 15-day book (10 past, today, 4 future days)
//   • Double-page spread on desktop, single-page on mobile
//   • Past and today's pages are editable handwriting views with debounced autosave
//   • Future pages are locked/greyed out with a padlock layout
//   • Ribbon bookmark (#A83232) that jumps back to today when clicked

import { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, useNavigate }           from 'react-router-dom'
import { motion, AnimatePresence }          from 'framer-motion'
import { PageFlip }                         from 'page-flip'
import { useAuth }                          from '@/contexts/AuthContext'
import { useUnlock }                        from '@/contexts/UnlockContext'
import { supabase }                         from '@/lib/supabase'

// ── Configuration Constants ──────────────────────────────────────────────────
// 30 past days (1 month window) + today + 5 future days = 36 pages.
// Must be an EVEN number so that in two-page spread mode, every spread
// always has both a left and right page (no blank half-empty book).
const PAST_DAYS   = 30
const FUTURE_DAYS = 5
const TOTAL_PAGES = PAST_DAYS + 1 + FUTURE_DAYS // 36 pages (even)
const TODAY_INDEX = PAST_DAYS                   // index 30 is baseDate (even, so left page)

// ── Date Formatting Helpers (Local Time) ──────────────────────────────────────
function getOffsetDateString(offset) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day   = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getOffsetDateHeader(offset) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    day:     'numeric',
    month:   'long',
    year:    'numeric',
  })
}

const MOODS = [
  {
    id: 'sun',
    label: 'Sun',
    svg: (
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '100%', height: '100%' }}>
        <path d="M 32,19 A 13,13 0 1,1 31.9,19 Z" />
        <path d="M 32,4 L 32,10" />
        <path d="M 32,54 L 32,60" />
        <path d="M 4,32 L 10,32" />
        <path d="M 54,32 L 60,32" />
        <path d="M 12,12 L 17,17" />
        <path d="M 47,47 L 52,52" />
        <path d="M 12,52 L 17,47" />
        <path d="M 47,17 L 52,12" />
      </svg>
    )
  },
  {
    id: 'rain',
    label: 'Rain',
    svg: (
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '100%', height: '100%' }}>
        <path d="M18 36a10 10 0 0 1 8-15 14 14 0 0 1 18 3 8 8 0 0 1 3 12 7 7 0 0 1-7 7H18a8 8 0 0 1 0-16" />
        <path d="M22 46l-2 6" />
        <path d="M30 48l-2 6" />
        <path d="M38 46l-2 6" />
        <path d="M46 48l-2 6" />
      </svg>
    )
  },
  {
    id: 'cloud',
    label: 'Cloud',
    svg: (
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '100%', height: '100%' }}>
        <path d="M18 40a12 12 0 0 1 10-18 16 16 0 0 1 20 4 10 10 0 0 1 4 14 8 8 0 0 1-8 8H18a10 10 0 0 1 0-20" />
        <path d="M14 42a12 12 0 0 1 8-16" opacity="0.5" />
      </svg>
    )
  },
  {
    id: 'heart',
    label: 'Heart',
    svg: (
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '100%', height: '100%' }}>
        <path d="M32 50C16 37 10 27 10 18C10 11 16 6 23 6C27 6 30 9 32 9C32 9 34 6 38 6C45 6 51 11 51 18C51 27 45 37 32 50Z" />
        <path d="M30 47C18 35 12 25 12 18C12 12 17 8 23 8" opacity="0.5" />
      </svg>
    )
  },
  {
    id: 'storm',
    label: 'Storm',
    svg: (
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '100%', height: '100%' }}>
        <path d="M18 36a10 10 0 0 1 8-15 14 14 0 0 1 18 3 8 8 0 0 1 3 12 7 7 0 0 1-7 7H18a8 8 0 0 1 0-16" />
        <path d="M31 40l-4 6h6l-4 8" />
      </svg>
    )
  }
]

function DiaryPage({
  dateStr,
  dateHeader,
  initialContent,
  initialMood,
  initialPhotoUrl,
  isFuture,
  user,
  onToggleFullView,
  onSaveSuccess,
  isFullView
}) {
  const [content,    setContent]    = useState(initialContent || '')
  const [mood,       setMood]       = useState(initialMood || null)
  const [photoUrl,   setPhotoUrl]   = useState(initialPhotoUrl || null)
  const [saveStatus, setSaveStatus] = useState('idle') // idle | typing | saving | saved | error
  const debounceTimerRef = useRef(null)

  const [resolvedPhotoUrl, setResolvedPhotoUrl] = useState(null)
  const [isPhotoLoading, setIsPhotoLoading] = useState(false)
  const [photoStatus, setPhotoStatus] = useState('idle') // idle | uploading | removing | error

  useEffect(() => {
    setContent(initialContent)
  }, [initialContent])

  useEffect(() => {
    setMood(initialMood)
  }, [initialMood])

  useEffect(() => {
    setPhotoUrl(initialPhotoUrl)
  }, [initialPhotoUrl])

  // Resolve secure signed URL for the photo (since bucket is private)
  useEffect(() => {
    let isMounted = true
    if (!photoUrl) {
      setResolvedPhotoUrl(null)
      return
    }

    const loadSignedUrl = async () => {
      setIsPhotoLoading(true)
      try {
        // Extract relative path from stored public URL if possible
        const parts = photoUrl.split('/diary-photos/')
        const relativePath = parts.length > 1 ? decodeURIComponent(parts[1]) : `${user.uid}/${dateStr}.jpg`
        
        const { data, error } = await supabase.storage
          .from('diary-photos')
          .createSignedUrl(relativePath, 86400) // 24 hours

        if (error) throw error
        if (isMounted && data?.signedUrl) {
          setResolvedPhotoUrl(data.signedUrl)
        }
      } catch (err) {
        console.error('[DiaryPage] Signed URL error:', err.message)
        if (isMounted) {
          setResolvedPhotoUrl(photoUrl) // fallback to direct URL
        }
      } finally {
        if (isMounted) {
          setIsPhotoLoading(false)
        }
      }
    }

    loadSignedUrl()
    return () => {
      isMounted = false
    }
  }, [photoUrl, user.uid, dateStr])

  const triggerAutosave = (newContent, newMood) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    setSaveStatus('typing')

    debounceTimerRef.current = setTimeout(async () => {
      setSaveStatus('saving')
      try {
        const { error } = await supabase
          .from('entries')
          .upsert(
            {
              user_id:    user.uid,
              entry_date: dateStr,
              content:    newContent,
              mood:       newMood,
              photo_url:  photoUrl,
              updated_at: new Date().toISOString()
            },
            { onConflict: 'user_id,entry_date' }
          )

        if (error) throw error

        setSaveStatus('saved')
        if (onSaveSuccess) {
          onSaveSuccess(newContent, newMood, photoUrl)
        }
        setTimeout(() => {
          setSaveStatus(prev => prev === 'saved' ? 'idle' : prev)
        }, 2000)

      } catch (err) {
        console.error('[DiaryPage] Autosave failed:', err.message)
        setSaveStatus('error')
      }
    }, 2000)
  }

  const handleChange = (e) => {
    const val = e.target.value
    setContent(val)
    triggerAutosave(val, mood)
  }

  const handleMoodSelect = (selectedMood) => {
    const nextMood = mood === selectedMood ? null : selectedMood
    setMood(nextMood)
    triggerAutosave(content, nextMood)
  }

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setPhotoStatus('uploading')
    try {
      // 1. Silent try to create bucket (in case it is missing)
      try {
        await supabase.storage.createBucket('diary-photos', { public: false })
      } catch (_) {
        // ignore
      }

      // 2. Upload with upsert: true
      const relativePath = `${user.uid}/${dateStr}.jpg`

      const { error: uploadError } = await supabase.storage
        .from('diary-photos')
        .upload(relativePath, file, {
          upsert: true,
          contentType: file.type || 'image/jpeg'
        })

      if (uploadError) throw uploadError

      // 3. Retrieve public URL to save to the DB table
      const { data } = supabase.storage.from('diary-photos').getPublicUrl(relativePath)
      const publicUrl = data.publicUrl

      // 4. Update the DB immediately to link the photo
      const { error: dbError } = await supabase
        .from('entries')
        .upsert(
          {
            user_id:    user.uid,
            entry_date: dateStr,
            content:    content,
            mood:       mood,
            photo_url:  publicUrl,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,entry_date' }
        )

      if (dbError) throw dbError

      setPhotoUrl(publicUrl)
      setPhotoStatus('idle')
      if (onSaveSuccess) {
        onSaveSuccess(content, mood, publicUrl)
      }
    } catch (err) {
      console.error('[DiaryPage] Upload error:', err.message)
      setPhotoStatus('error')
    }
  }

  const handlePhotoRemove = async (e) => {
    e.stopPropagation()
    e.preventDefault()
    
    setPhotoStatus('removing')
    try {
      const parts = photoUrl ? photoUrl.split('/diary-photos/') : []
      const relativePath = parts.length > 1 ? decodeURIComponent(parts[1]) : `${user.uid}/${dateStr}.jpg`

      // 1. Delete from Supabase Storage
      await supabase.storage.from('diary-photos').remove([relativePath])

      // 2. Clear photo_url in entries table
      const { error: dbError } = await supabase
        .from('entries')
        .upsert(
          {
            user_id:    user.uid,
            entry_date: dateStr,
            content:    content,
            mood:       mood,
            photo_url:  null,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,entry_date' }
        )

      if (dbError) throw dbError

      setPhotoUrl(null)
      setResolvedPhotoUrl(null)
      setPhotoStatus('idle')
      if (onSaveSuccess) {
        onSaveSuccess(content, mood, null)
      }
    } catch (err) {
      console.error('[DiaryPage] Remove error:', err.message)
      setPhotoStatus('error')
    }
  }

  const textareaRef = useRef(null)
  const photoSlotRef = useRef(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return

    const stopNative = (e) => {
      e.stopPropagation()
    }

    el.addEventListener('mousedown', stopNative)
    el.addEventListener('touchstart', stopNative)
    el.addEventListener('pointerdown', stopNative)

    return () => {
      el.removeEventListener('mousedown', stopNative)
      el.removeEventListener('touchstart', stopNative)
      el.removeEventListener('pointerdown', stopNative)
    }
  }, [])

  const handlePhotoRemoveRef = useRef(handlePhotoRemove)
  useEffect(() => {
    handlePhotoRemoveRef.current = handlePhotoRemove
  }, [handlePhotoRemove])

  useEffect(() => {
    const el = photoSlotRef.current
    if (!el) return

    const stopNative = (e) => {
      e.stopPropagation()
      
      // Since native stopPropagation prevents React synthetic events from firing,
      // we must manually trigger the remove button action if it was clicked.
      if (e.type === 'click' && e.target.closest('.remove-btn')) {
        handlePhotoRemoveRef.current(e)
      }
    }

    const events = [
      'click',
      'mousedown',
      'mouseup',
      'touchstart',
      'touchend',
      'pointerdown',
      'pointerup'
    ]

    events.forEach(evt => el.addEventListener(evt, stopNative))

    return () => {
      events.forEach(evt => el.removeEventListener(evt, stopNative))
    }
  }, [])

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [])

  if (isFuture) {
    return (
      <div className="diary-page-sheet locked-page">
        <header className="diary-header">
          <time className="diary-date">{dateHeader}</time>
        </header>
        <div className="lock-overlay">
          <svg className="lock-icon" viewBox="0 0 24 24" width="44" height="44">
            <path
              fill="#C9B79C"
              d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 5a3 3 0 0 1 6 0v3H9V7zm3 9a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"
            />
          </svg>
          <span className="lock-text">not written yet</span>
        </div>
      </div>
    )
  }

  return (
    <div className="diary-page-sheet">
      <header className="diary-header">
        <time className="diary-date">{dateHeader}</time>
        
        <div className="flex items-center gap-4 ml-auto relative z-10">
          <AnimatePresence mode="wait">
            {saveStatus !== 'idle' && (
              <motion.span
                key={saveStatus}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                className={`page-save-status ${saveStatus === 'error' ? 'status-err' : ''}`}
              >
                {saveStatus === 'typing' && 'ink drying...'}
                {saveStatus === 'saving' && 'ink drying...'}
                {saveStatus === 'saved' && 'saved'}
                {saveStatus === 'error' && 'ink smudged'}
              </motion.span>
            )}
          </AnimatePresence>

          <div className={`diary-mood-picker ${mood ? 'has-selected' : ''}`}>
            {MOODS.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleMoodSelect(m.id)
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className={`mood-doodle-btn ${mood === m.id ? 'is-active' : ''}`}
                title={mood === m.id ? `Feeling ${m.label} (Tap to change)` : `Mark day as ${m.label}`}
              >
                {m.svg}
              </button>
            ))}
          </div>
        </div>
      </header>
      <textarea
        ref={textareaRef}
        value={content}
        onChange={handleChange}
        placeholder="Write your heart out..."
        className="diary-editor"
        spellCheck="false"
      />
      
      {/* ── Optional Taped-in Polaroid Photo ── */}
      <div 
        ref={photoSlotRef}
        className="diary-photo-slot"
      >
        <input
          type="file"
          accept="image/*"
          onChange={handlePhotoUpload}
          style={{ display: 'none' }}
          id={`photo-file-${dateStr}`}
        />

        {photoUrl ? (
          <div className="diary-photo-taped">
            <img 
              src={resolvedPhotoUrl || photoUrl} 
              alt="Taped memory" 
              className="diary-photo-img" 
              loading="lazy"
            />
            <div className="diary-photo-actions">
              <label 
                htmlFor={`photo-file-${dateStr}`} 
                className="diary-photo-action-btn replace-btn"
              >
                Replace Photo
              </label>
              <button 
                type="button" 
                onClick={handlePhotoRemove} 
                className="diary-photo-action-btn remove-btn"
              >
                Remove Photo
              </button>
            </div>
          </div>
        ) : photoStatus === 'uploading' ? (
          <div className="diary-photo-placeholder uploading">
            <div className="loading-spinner small" style={{ borderTopColor: '#3B2A1E', width: 20, height: 20 }} />
            <span className="photo-placeholder-text" style={{ marginTop: 8 }}>Taping memory...</span>
          </div>
        ) : photoStatus === 'removing' ? (
          <div className="diary-photo-placeholder uploading">
            <div className="loading-spinner small" style={{ borderTopColor: '#3B2A1E', width: 20, height: 20 }} />
            <span className="photo-placeholder-text" style={{ marginTop: 8 }}>Removing...</span>
          </div>
        ) : photoStatus === 'error' ? (
          <label 
            htmlFor={`photo-file-${dateStr}`} 
            className="diary-photo-placeholder"
            style={{ borderColor: '#A83232', backgroundColor: 'rgba(168, 50, 50, 0.05)' }}
          >
            <span className="photo-placeholder-text" style={{ color: '#A83232' }}>Upload failed.<br/>Try again?</span>
          </label>
        ) : (
          <label 
            htmlFor={`photo-file-${dateStr}`} 
            className="diary-photo-placeholder"
          >
            <svg 
              viewBox="0 0 64 64" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              className="placeholder-camera-icon"
            >
              <path d="M12 22h40v26H12z" />
              <path d="M22 22v-4h20v4" />
              <circle cx="32" cy="35" r="7" />
              <path d="M46 26h2" />
            </svg>
            <span className="photo-placeholder-text">tape a memory</span>
          </label>
        )}
      </div>

      <button
        type="button"
        onClick={onToggleFullView}
        className="diary-fullview-btn"
      >
        {isFullView ? 'Close Full Page View' : 'View Fully'}
      </button>
    </div>
  )
}

// ── Main Home / Book Component ───────────────────────────────────────────────
export default function DiaryHome() {
  const { user, signOut } = useAuth()
  const { lock }          = useUnlock()
  const { date: urlDate } = useParams()
  const navigate = useNavigate()

  const isProgrammaticFlipRef = useRef(false)
  const urlDateRef = useRef(urlDate)
  const datePickerRef = useRef(null)

  // Sync urlDate to ref to avoid stale closures in listeners
  useEffect(() => {
    urlDateRef.current = urlDate
  }, [urlDate])

  // Base date around which we align the book range, stable per mount session
  const [baseDate, setBaseDate] = useState(() => {
    return urlDate || getOffsetDateString(0)
  })

  // Date generators relative to baseDate
  const getOffsetDateStringFromBase = (offset) => {
    const base = new Date(baseDate + 'T00:00:00')
    base.setDate(base.getDate() + offset)
    const year = base.getFullYear()
    const month = String(base.getMonth() + 1).padStart(2, '0')
    const day = String(base.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const getOffsetDateHeaderFromBase = (offset) => {
    const base = new Date(baseDate + 'T00:00:00')
    base.setDate(base.getDate() + offset)
    return base.toLocaleDateString('en-US', {
      weekday: 'long',
      day:     'numeric',
      month:   'long',
      year:    'numeric',
    })
  }

  // 1. Generate date range structure relative to baseDate
  const dateList = useMemo(() => {
    const list = []
    const today = new Date()
    today.setHours(0,0,0,0)

    for (let i = -PAST_DAYS; i <= FUTURE_DAYS; i++) {
      const dateStr = getOffsetDateStringFromBase(i)
      const d = new Date(dateStr + 'T00:00:00')
      list.push({
        dateStr,
        dateHeader: getOffsetDateHeaderFromBase(i),
        isFuture:   d > today,
        offset:     i,
      })
    }
    return list
  }, [baseDate])

  // If URL changes to a date outside dateList, sync baseDate so the book loads that range
  useEffect(() => {
    if (urlDate) {
      const exists = dateList.some(day => day.dateStr === urlDate)
      if (!exists) {
        setBaseDate(urlDate)
      }
    }
  }, [urlDate, dateList])

  const initialActiveIndex = useMemo(() => {
    if (!urlDate) return TODAY_INDEX
    const idx = dateList.findIndex(day => day.dateStr === urlDate)
    return idx !== -1 ? idx : TODAY_INDEX
  }, [urlDate, dateList])

  const [isLoading,      setIsLoading]      = useState(true)
  const [entriesMap,     setEntriesMap]     = useState({})
  const [activeIndex,    setActiveIndex]    = useState(initialActiveIndex)
  const [flipInstance,   setFlipInstance]   = useState(null)
  const [isFullView,     setIsFullView]     = useState(false)
  const [isBookReady,    setIsBookReady]    = useState(false)

  // ── Memories / Archive State ────────────────────────────────────────────────
  const [allMemories,     setAllMemories]     = useState([])
  const [isMemoriesOpen,  setIsMemoriesOpen]  = useState(false)
  const [loadingMemories, setLoadingMemories] = useState(false)

  const loadAllMemories = async () => {
    if (!user) return
    setLoadingMemories(true)
    try {
      const { data, error } = await supabase
        .from('entries')
        .select('entry_date, mood, content, photo_url')
        .eq('user_id', user.uid)
        .order('entry_date', { ascending: false })
      if (!error && data) {
        setAllMemories(data)
      }
    } catch (err) {
      console.error('[DiaryHome] Failed to load memories:', err)
    } finally {
      setLoadingMemories(false)
    }
  }

  const handleMemorySelect = (dateStr) => {
    const targetIndex = dateList.findIndex(day => day.dateStr === dateStr)
    if (targetIndex !== -1) {
      if (flipInstance) {
        isProgrammaticFlipRef.current = true
        flipInstance.flip(targetIndex)
      }
      setActiveIndex(targetIndex)
      navigate(`/diary/${dateStr}`, { replace: true })
    } else {
      setBaseDate(dateStr)
      navigate(`/diary/${dateStr}`, { replace: true })
    }
  }

  const closeFullView = () => {
    setIsBookReady(false)
    setIsFullView(false)
  }

  const handleCloseDiary = () => {
    if (isFullView) {
      closeFullView()
      return
    }
    lock()
    navigate('/unlock', { replace: true })
  }

  const bookRef = useRef(null)

  // 2. Fetch all entries in the range from Supabase
  useEffect(() => {
    if (!user) return

    async function loadEntries() {
      try {
        const startRange = dateList[0].dateStr
        const endRange   = dateList[dateList.length - 1].dateStr

        const { data, error } = await supabase
          .from('entries')
          .select('entry_date, content, mood, photo_url')
          .eq('user_id', user.uid)
          .gte('entry_date', startRange)
          .lte('entry_date', endRange)

        if (error) throw error

        const mapping = {}
        if (data) {
          data.forEach(item => {
            mapping[item.entry_date] = {
              content:   item.content || '',
              mood:      item.mood || null,
              photo_url: item.photo_url || null
            }
          })
        }
        setEntriesMap(mapping)

      } catch (err) {
        console.error('[DiaryHome] Loading entries failed:', err.message)
      } finally {
        setIsLoading(false)
      }
    }

    loadEntries()
  }, [user, dateList])

  // 3. Initialize PageFlip after data is loaded and DOM rendered
  useEffect(() => {
    if (isLoading || isFullView) return

    // Allow DOM to settle before pageflip measurements
    const timer = setTimeout(() => {
      if (!bookRef.current) return

      try {
        const pageFlip = new PageFlip(bookRef.current, {
          width:               500,
          height:              660,
          size:                'fixed',
          minWidth:            320,
          maxWidth:            550,
          minHeight:           400,
          maxHeight:           720,
          drawShadow:          true,
          maxShadowOpacity:    0.2,
          showCover:           false,
          usePortrait:         false,
          mobileScrollSupport: true,
          swipeDistance:       20,
          startPage:           activeIndex,
          disableFlipByClick:  true,
        })

        const pagesInDOM = document.querySelectorAll('.diary-page-sheet')
        console.log('[DiaryHome] Pages found in DOM:', pagesInDOM.length)

        pageFlip.loadFromHTML(pagesInDOM)

        console.log('[DiaryHome] Pages loaded in PageFlip:', pageFlip.getPageCount())

        // Sync flip index to React state and URL
        pageFlip.on('flip', (e) => {
          const newIndex = e.data
          setActiveIndex(newIndex)
          
          if (isProgrammaticFlipRef.current) {
            const targetIndex = dateList.findIndex(day => day.dateStr === urlDateRef.current)
            if (newIndex === targetIndex) {
              isProgrammaticFlipRef.current = false
            }
          } else {
            const targetDate = dateList[newIndex]?.dateStr
            if (targetDate) {
              navigate(`/diary/${targetDate}`, { replace: true })
            }
          }
        })

        // Handle resize events explicitly
        pageFlip.on('changeOrientation', () => {
          pageFlip.update()
        })

        setFlipInstance(pageFlip)
        setIsBookReady(true)

      } catch (err) {
        console.error('[DiaryHome] PageFlip failed to init:', err)
      }
    }, 100)

    return () => {
      clearTimeout(timer)
      setIsBookReady(false)
      if (flipInstance) {
        try {
          flipInstance.destroy()
        } catch (e) {
          // ignore double-destroy errors
        }
      }
    }
  }, [isLoading, isFullView])

  // 4. Listen to browser navigation changes (Back/Forward) and flip pages programmatically
  useEffect(() => {
    if (flipInstance && urlDate) {
      const targetIndex = dateList.findIndex(day => day.dateStr === urlDate)
      if (targetIndex !== -1) {
        const currentPage = flipInstance.getCurrentPageIndex()
        if (currentPage !== targetIndex && !isProgrammaticFlipRef.current) {
          isProgrammaticFlipRef.current = true
          flipInstance.flip(targetIndex)
        }
      }
    }
  }, [urlDate, flipInstance, dateList])

  // Navigation helpers
  const handlePrev = () => {
    console.log('[DiaryHome] Prev button clicked, flipInstance exists:', !!flipInstance)
    flipInstance?.flipPrev()
  }
  const handleNext = () => {
    console.log('[DiaryHome] Next button clicked, flipInstance exists:', !!flipInstance)
    flipInstance?.flipNext()
  }

  const handleDateJump = (e) => {
    const selected = e.target.value
    if (!selected) return

    const targetIndex = dateList.findIndex(day => day.dateStr === selected)
    if (targetIndex !== -1) {
      if (flipInstance) {
        isProgrammaticFlipRef.current = true
        flipInstance.flip(targetIndex)
      }
      setActiveIndex(targetIndex)
      navigate(`/diary/${selected}`, { replace: true })
    } else {
      setBaseDate(selected)
      navigate(`/diary/${selected}`, { replace: true })
    }
  }

  // Return to today ribbon bookmark action
  const handleJumpToToday = () => {
    const todayStr = getOffsetDateString(0)
    const todayIndex = dateList.findIndex(day => day.dateStr === todayStr)
    if (todayIndex !== -1) {
      if (flipInstance && activeIndex !== todayIndex) {
        isProgrammaticFlipRef.current = true
        flipInstance.flip(todayIndex)
        setActiveIndex(todayIndex)
        navigate(`/diary/${todayStr}`, { replace: true })
      }
    } else {
      setBaseDate(todayStr)
      navigate(`/diary/${todayStr}`, { replace: true })
    }
  }

  // Sync page saves back to the main entriesMap to keep Book and Full View modes in sync
  const handleSaveSuccess = (dateStr, content, mood, photoUrl) => {
    setEntriesMap((prev) => ({
      ...prev,
      [dateStr]: {
        ...prev[dateStr],
        content,
        mood,
        photo_url: photoUrl
      }
    }))
  }

  // Pre-render list of pages to keep references stable
  const renderedPages = useMemo(() => {
    return dateList.map((day) => (
      <DiaryPage
        key={day.dateStr}
        dateStr={day.dateStr}
        dateHeader={day.dateHeader}
        initialContent={entriesMap[day.dateStr]?.content || ''}
        initialMood={entriesMap[day.dateStr]?.mood || null}
        initialPhotoUrl={entriesMap[day.dateStr]?.photo_url || null}
        isFuture={day.isFuture}
        user={user}
        onToggleFullView={() => setIsFullView(true)}
        onSaveSuccess={(c, m, p) => handleSaveSuccess(day.dateStr, c, m, p)}
        isFullView={false}
      />
    ))
  }, [dateList, entriesMap, user])

  const isTodayVisible = useMemo(() => {
    const todayStr = getOffsetDateString(0)
    const todayIndex = dateList.findIndex(day => day.dateStr === todayStr)
    if (todayIndex === -1) return false
    return activeIndex === todayIndex || activeIndex + 1 === todayIndex
  }, [activeIndex, dateList])

  return (
    <div className={`diary-wrapper ${isFullView ? 'full-view-mode' : ''}`}>
      {/* SVG clip-path definitions for torn corners */}
      <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }}>
        <defs>
          <clipPath id="photo-torn-clip" clipPathUnits="objectBoundingBox">
            <path d="M 0.03, 0.04 
                     C 0.2, 0.02, 0.4, 0.03, 0.6, 0.02 
                     C 0.8, 0.03, 0.9, 0.02, 0.97, 0.03 
                     C 0.96, 0.2, 0.98, 0.4, 0.97, 0.6 
                     C 0.98, 0.8, 0.96, 0.9, 0.96, 0.97 
                     C 0.8, 0.96, 0.6, 0.98, 0.4, 0.97 
                     C 0.2, 0.98, 0.1, 0.96, 0.03, 0.96 
                     C 0.04, 0.8, 0.02, 0.6, 0.03, 0.4 
                     C 0.02, 0.2, 0.04, 0.1, 0.03, 0.04 Z" />
          </clipPath>
        </defs>
      </svg>
      {/* ── Custom stylesheet for realistic book spines, pages and bookmark ribbon ── */}
      <style>{`
        .diary-wrapper {
          position: relative;
          min-height: 100vh;
          background-color: #F6EEE0;
          color: #3B2A1E;
          overflow-x: hidden;
          font-family: 'EB Garamond', Georgia, serif;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        /* Top control header */
        .diary-top-nav {
          width: 100%;
          max-width: 1100px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 24px;
          box-sizing: border-box;
          z-index: 10;
        }

        .diary-title-label {
          font-size: 15px;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          color: #9E8B72;
          font-weight: 500;
        }

        .diary-close-btn {
          font-size: 13px;
          color: #9E8B72;
          text-transform: uppercase;
          letter-spacing: 0.15em;
          background: transparent;
          border: none;
          cursor: pointer;
          transition: color 0.2s;
        }
        .diary-close-btn:hover {
          color: #3B2A1E;
        }

        .diary-jump-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          position: relative;
          background: rgba(255, 255, 255, 0.6);
          border: 1px solid rgba(201, 162, 39, 0.3);
          color: #5C4A2A;
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 13px;
          font-weight: 500;
          padding: 5px 14px;
          border-radius: 20px;
          cursor: pointer;
          transition: all 0.2s ease;
          box-shadow: 0 2px 6px rgba(0,0,0,0.04);
        }
        .diary-jump-btn:hover {
          background: rgba(201, 162, 39, 0.12);
          border-color: #C9A227;
          transform: translateY(-1px);
        }

        /* 3D Book spine & shadows */
        .book-outer-container {
          position: relative;
          width: 100%;
          max-width: 1080px;
          margin: 12px auto auto auto;
          padding: 0 60px;
          box-sizing: border-box;
          display: flex;
          justify-content: center;
          align-items: center;
        }

        .book-viewport {
          position: relative;
          z-index: 1;
          width: 1000px;
          height: 660px;
          box-shadow: 0 16px 44px rgba(0, 0, 0, 0.12), 0 4px 12px rgba(0, 0, 0, 0.05);
          border-radius: 8px;
          overflow: hidden;
          background-color: transparent;
        }

        /* Base CSS required by st-pageflip */
        .stf__parent {
          position: relative;
          display: block;
          box-sizing: border-box;
        }
        .stf__wrapper {
          position: relative;
          width: 100%;
          box-sizing: border-box;
        }
        .stf__block {
          position: absolute;
          width: 100%;
          height: 100%;
          box-sizing: border-box;
          perspective: 2000px;
        }
        .stf__item {
          display: none;
          position: absolute;
          transform-style: preserve-3d;
        }

        /* Prevent page-flip shadows from blocking clicks to the textarea */
        .stf__outerShadow,
        .stf__innerShadow,
        .stf__hardShadow,
        .stf__hardInnerShadow {
          pointer-events: none !important;
        }

        /* Ruled Paper Sheets */
        .diary-page-sheet {
          background-color: #F6EEE0;
          width: 100%;
          height: 100%;
          box-sizing: border-box;
          padding: 48px;
          position: relative;
          display: none; /* hidden until page-flip mounts and overrides this */
          flex-direction: column;
          overflow: hidden;
        }

        /* Subtle paper grain texture using SVG turbulence filter */
        .diary-page-sheet::before {
          content: '';
          position: absolute;
          inset: 0;
          pointer-events: none;
          background-color: transparent;
          filter: url(#paper-grain);
          z-index: 1;
        }

        /* Realistic book spine gutter shadows */
        .diary-page-sheet.--left {
          box-shadow: inset -24px 0 30px -20px rgba(0,0,0,0.12);
          border-right: 1px solid rgba(59, 42, 30, 0.08);
        }
        .diary-page-sheet.--right {
          box-shadow: inset 24px 0 30px -20px rgba(0,0,0,0.12);
          border-left: 1px solid rgba(59, 42, 30, 0.08);
        }

        /* Page Headers */
        .diary-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          border-bottom: 1px double rgba(201, 183, 156, 0.4);
          padding-bottom: 12px;
          position: relative;
          z-index: 2;
        }

        .diary-date {
          font-size: 21px;
          font-weight: 500;
          letter-spacing: -0.01em;
          color: #3B2A1E;
        }

        .page-save-status {
          font-size: 13px;
          font-style: italic;
          color: #9E8B72;
        }
        .page-save-status.status-err {
          color: #A83232;
        }

        /* Handwriting Textarea */
        .diary-editor {
          flex: 1;
          width: 100%;
          font-family: 'Caveat', cursive;
          font-size: 25px;
          line-height: 32px;
          color: #3B2A1E;
          background-color: transparent;
          background-image: linear-gradient(
            to bottom,
            transparent 31px,
            rgba(201, 183, 156, 0.3) 31px,
            rgba(201, 183, 156, 0.3) 32px
          );
          background-size: 100% 32px;
          background-attachment: local;
          border: none;
          outline: none;
          resize: none;
          padding: 0;
          margin: 0;
          box-sizing: border-box;
          padding-top: 1px;
          position: relative;
          z-index: 2;
        }
        .diary-editor::placeholder {
          color: rgba(59, 42, 30, 0.2);
        }

        /* Future locked page overlay */
        .locked-page {
          background-color: #ECE5D7;
        }
        .locked-page::after {
          content: '';
          position: absolute;
          inset: 0;
          background-color: rgba(0,0,0,0.02);
          pointer-events: none;
          z-index: 2;
        }
        .lock-overlay {
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          gap: 12px;
          position: relative;
          z-index: 3;
        }
        .lock-text {
          font-family: 'EB Garamond', Georgia, serif;
          font-style: italic;
          font-size: 18px;
          color: #9E8B72;
          letter-spacing: 0.05em;
        }

        /* Navigation Arrows on sides */
        .nav-arrow {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          background: transparent;
          border: none;
          font-size: 52px;
          color: rgba(201, 183, 156, 0.45);
          cursor: pointer;
          z-index: 100; /* Set higher than the book viewport and shadows */
          transition: color 0.2s, scale 0.2s;
          user-select: none;
          padding: 10px;
        }
        .nav-arrow:hover:not(:disabled) {
          color: #3B2A1E;
          scale: 1.15;
        }
        .nav-arrow:disabled {
          opacity: 0.15;
          cursor: default;
        }
        .nav-arrow.prev {
          left: 16px;
        }
        .nav-arrow.next {
          right: 16px;
        }

        /* Silk Bookmark Ribbon */
        .bookmark-ribbon {
          position: absolute;
          top: -4px;
          right: 90px;
          width: 24px;
          height: 110px;
          background-color: #A83232;
          box-shadow: 0 4px 10px rgba(0,0,0,0.2), inset 0 -16px 0 #7A2323;
          cursor: pointer;
          z-index: 50;
          transform-origin: top center;
          transition: height 0.45s cubic-bezier(0.25, 1, 0.5, 1), transform 0.25s ease;
        }
        .bookmark-ribbon:hover {
          transform: scaleY(1.06);
          background-color: #B53C3C;
        }
        .bookmark-ribbon.today-active {
          height: 44px; /* short active status */
          cursor: default;
        }
        .bookmark-ribbon.today-active:hover {
          transform: none;
          background-color: #A83232;
        }
        .bookmark-ribbon::after {
          content: '';
          position: absolute;
          bottom: 0;
          left: 0;
          width: 0;
          height: 0;
          border-left: 12px solid transparent;
          border-right: 12px solid transparent;
          border-bottom: 12px solid #F6EEE0; /* cuts V shape matching background */
        }

        /* Mood Selector Layout */
        .diary-mood-picker {
          display: flex;
          gap: 12px;
          align-items: center;
          position: relative;
          z-index: 10;
        }

        .mood-doodle-btn {
          width: 32px;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: transparent;
          border: none;
          color: #3B2A1E;
          cursor: pointer;
          opacity: 0.15; /* pencil guide opacity */
          transition: opacity 0.25s ease, transform 0.25s ease, width 0.25s ease, margin 0.25s ease;
          padding: 0;
        }

        .mood-doodle-btn:hover {
          opacity: 0.5;
          transform: scale(1.15);
        }

        /* When a mood is selected:
           If it's the active one, it gets full opacity (dark ink)
           If a mood is selected but it's NOT the active one, it gets hidden (opacity 0) */
        .diary-mood-picker.has-selected .mood-doodle-btn {
          opacity: 0;
          pointer-events: none;
          width: 0;
          height: 0;
          margin: 0;
          overflow: hidden;
        }

        .diary-mood-picker.has-selected .mood-doodle-btn.is-active {
          opacity: 1; /* full ink */
          pointer-events: auto;
          width: 32px;
          height: 32px;
          transform: scale(1.25) rotate(-4deg); /* stamped look! */
        }

        .diary-fullview-btn {
          font-family: 'EB Garamond', Georgia, serif;
          font-size: 14px;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          color: #9E8B72;
          background: transparent;
          border: none;
          cursor: pointer;
          margin-top: auto; /* push to bottom of sheet */
          padding-top: 16px;
          align-self: center;
          transition: color 0.2s;
          position: relative;
          z-index: 5;
        }
        .diary-fullview-btn:hover {
          color: #3B2A1E;
        }

        /* Focus Mode container size overrides */
        .diary-wrapper.full-view-mode .book-viewport {
          width: 100%;
          max-width: 680px;
          min-height: calc(100vh - 160px);
          box-shadow: 0 16px 44px rgba(0, 0, 0, 0.12);
          border-radius: 8px;
          background-color: #F6EEE0;
        }

        .diary-wrapper.full-view-mode .diary-page-sheet {
          display: flex !important;
          min-height: calc(100vh - 160px);
        }

        @media (max-width: 768px) {
          .book-outer-container {
            padding: 0 16px;
          }
          .nav-arrow {
            display: none; /* touch gestures are primary on mobile */
          }
          .bookmark-ribbon {
            right: 40px;
          }
        }

        /* ── Phase 5: Polaroid Photo Taped-in Styles ── */
        .diary-photo-slot {
          display: flex;
          justify-content: center;
          align-items: center;
          margin-top: 12px;
          min-height: 195px;
          position: relative;
          z-index: 5;
        }

        .diary-photo-placeholder {
          width: 150px;
          height: 150px;
          border: 1.5px dashed #C9B79C;
          border-radius: 4px;
          background-color: rgba(201, 183, 156, 0.05);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.25s ease;
          position: relative;
        }

        .diary-photo-placeholder:hover {
          background-color: rgba(201, 183, 156, 0.12);
          border-color: #3B2A1E;
        }

        .placeholder-camera-icon {
          width: 28px;
          height: 28px;
          color: #9E8B72;
          margin-bottom: 6px;
          opacity: 0.6;
          transition: opacity 0.2s;
        }

        .diary-photo-placeholder:hover .placeholder-camera-icon {
          color: #3B2A1E;
          opacity: 0.9;
        }

        .photo-placeholder-text {
          font-family: 'EB Garamond', Georgia, serif;
          font-style: italic;
          font-size: 13px;
          color: #9E8B72;
          letter-spacing: 0.05em;
          transition: color 0.2s;
        }

        .diary-photo-placeholder:hover .photo-placeholder-text {
          color: #3B2A1E;
        }

        /* Taped photo Polaroid look */
        .diary-photo-taped {
          position: relative;
          width: 160px;
          height: 180px;
          padding: 8px 8px 24px 8px;
          background-color: #FAF6EE;
          box-shadow: 0 6px 18px rgba(59, 42, 30, 0.14), 0 2px 5px rgba(59, 42, 30, 0.08);
          transform: rotate(-2.5deg);
          transition: transform 0.3s ease;
          clip-path: url(#photo-torn-clip);
        }

        .diary-photo-taped:hover {
          transform: rotate(1deg) scale(1.03);
        }

        /* Frosted matte masking tape at the top of the photo */
        .diary-photo-taped::before {
          content: '';
          position: absolute;
          top: -10px;
          left: 50%;
          transform: translateX(-50%) rotate(1deg);
          width: 60px;
          height: 18px;
          background: rgba(246, 238, 224, 0.65);
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
          backdrop-filter: blur(1.5px);
          border-left: 2px dotted rgba(59, 42, 30, 0.1);
          border-right: 2px dotted rgba(59, 42, 30, 0.1);
          z-index: 10;
        }

        .diary-photo-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 1px;
          background-color: #EFE6D5;
        }

        /* Handwritten actions layer shown on hover */
        .diary-photo-actions {
          position: absolute;
          inset: 0;
          background: rgba(246, 238, 224, 0.9);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
          opacity: 0;
          transition: opacity 0.25s ease;
          border-radius: 1px;
          z-index: 5;
        }

        .diary-photo-taped:hover .diary-photo-actions {
          opacity: 1;
        }

        .diary-photo-action-btn {
          font-family: 'EB Garamond', Georgia, serif;
          font-style: italic;
          font-size: 14px;
          background: transparent;
          border: none;
          cursor: pointer;
          color: #9E8B72;
          transition: color 0.2s, transform 0.2s;
        }

        .diary-photo-action-btn:hover {
          color: #3B2A1E;
          transform: scale(1.05);
        }

        .diary-photo-action-btn.remove-btn {
          color: #A83232;
        }

        .diary-photo-action-btn.remove-btn:hover {
          color: #7A2323;
        }

        /* Loading spinner */
        .diary-photo-placeholder.uploading {
          border-color: #9E8B72;
          cursor: default;
        }
      `}</style>

      {/* ── Inline SVG Turbulence Filter for tactile paper grain ── */}
      <svg style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}>
        <filter id="paper-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" result="noise" />
          <feColorMatrix type="matrix" values="0 0 0 0 0   0 0 0 0 0   0 0 0 0 0  0 0 0 0.04 0" />
          <feBlend mode="multiply" in="SourceGraphic" in2="noise" />
        </filter>
      </svg>

      {/* Header controls */}
      <header className="diary-top-nav">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span className="diary-title-label">{isFullView ? 'Focus Mode' : 'My Diary'}</span>
          {!isFullView && (
            <>
              <button
                type="button"
                onClick={() => {
                  loadAllMemories()
                  setIsMemoriesOpen(true)
                }}
                className="diary-jump-btn"
                title="View all past memories"
              >
                <span>📖</span>
                <span>Memories</span>
              </button>

              <button
                type="button"
                onClick={() => datePickerRef.current?.showPicker ? datePickerRef.current.showPicker() : datePickerRef.current?.focus()}
                className="diary-jump-btn"
                title="Jump to a specific date"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Jump to Date</span>
                <input
                  ref={datePickerRef}
                  type="date"
                  value={dateList[activeIndex]?.dateStr || ''}
                  onChange={handleDateJump}
                  style={{
                    position: 'absolute',
                    opacity: 0,
                    width: '1px',
                    height: '1px',
                    pointerEvents: 'none',
                  }}
                  tabIndex={-1}
                />
              </button>
            </>
          )}
        </div>
        <button onClick={handleCloseDiary} className="diary-close-btn">
          {isFullView ? 'Back to Book' : 'Close Diary'}
        </button>
      </header>

      {/* Interactive PageFlip book container */}
      <div className="book-outer-container">
        {/* Ribbon Bookmark */}
        {!isFullView && (
          <div
            onClick={handleJumpToToday}
            className={`bookmark-ribbon ${isTodayVisible ? 'today-active' : ''}`}
            title={isTodayVisible ? 'Opened to today' : 'Flip back to today'}
          />
        )}

        {/* Desktop click navigation arrows */}
        {!isFullView && (
          <button
            className="nav-arrow prev"
            onClick={handlePrev}
            disabled={isLoading || activeIndex === 0}
            aria-label="Previous page"
          >
            ‹
          </button>
        )}

        <div
          className="book-viewport"
          style={{
            opacity:    isLoading || isBookReady || isFullView ? 1 : 0,
            transition: 'opacity 0.15s ease',
          }}
        >
          {isLoading ? (
            <div
              style={{ width: 500, height: 660, backgroundColor: '#F6EEE0' }}
              className="flex items-center justify-center text-[#9E8B72] italic"
            >
              Opening pages...
            </div>
          ) : isFullView ? (
            <DiaryPage
              dateStr={dateList[activeIndex].dateStr}
              dateHeader={dateList[activeIndex].dateHeader}
              initialContent={entriesMap[dateList[activeIndex].dateStr]?.content || ''}
              initialMood={entriesMap[dateList[activeIndex].dateStr]?.mood || null}
              initialPhotoUrl={entriesMap[dateList[activeIndex].dateStr]?.photo_url || null}
              isFuture={dateList[activeIndex].isFuture}
              user={user}
              onToggleFullView={closeFullView}
              onSaveSuccess={(c, m, p) => handleSaveSuccess(dateList[activeIndex].dateStr, c, m, p)}
              isFullView={true}
            />
          ) : (
            <div ref={bookRef}>
              {renderedPages}
            </div>
          )}
        </div>

        {!isFullView && (
          <button
            className="nav-arrow next"
            onClick={handleNext}
            disabled={isLoading || activeIndex >= TOTAL_PAGES - 2}
            aria-label="Next page"
          >
            ›
          </button>
        )}
      </div>

      {/* Memories Slide-Over Drawer */}
      <AnimatePresence>
        {isMemoriesOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 100,
              display: 'flex',
              justifyContent: 'flex-start',
            }}
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMemoriesOpen(false)}
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(59, 42, 30, 0.4)',
                backdropFilter: 'blur(3px)',
              }}
            />

            {/* Drawer Panel */}
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 240 }}
              style={{
                position: 'relative',
                zIndex: 1,
                width: '100%',
                maxWidth: '380px',
                height: '100%',
                backgroundColor: '#F6EEE0',
                borderRight: '1px solid rgba(201, 162, 39, 0.3)',
                boxShadow: '8px 0 32px rgba(0,0,0,0.18)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              {/* Header */}
              <div
                style={{
                  padding: '24px 24px 18px',
                  borderBottom: '1px solid rgba(201, 162, 39, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontFamily: "'Playfair Display', Georgia, serif",
                      fontSize: '22px',
                      color: '#5C4A2A',
                      fontWeight: 600,
                    }}
                  >
                    Your Memories
                  </h2>
                  <p
                    style={{
                      margin: '4px 0 0 0',
                      fontFamily: "'EB Garamond', Georgia, serif",
                      fontSize: '14px',
                      color: '#9E8B72',
                      fontStyle: 'italic',
                    }}
                  >
                    All past writings across time
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMemoriesOpen(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '22px',
                    color: '#9E8B72',
                    cursor: 'pointer',
                    padding: '4px 8px',
                    lineHeight: 1,
                  }}
                  title="Close memories"
                >
                  ✕
                </button>
              </div>

              {/* Entries list */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '16px 20px',
                }}
              >
                {loadingMemories ? (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: '#9E8B72', fontStyle: 'italic' }}>
                    Gathering your memories...
                  </div>
                ) : allMemories.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '48px 16px', color: '#9E8B72' }}>
                    <p style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '18px', color: '#5C4A2A' }}>
                      No entries yet
                    </p>
                    <p style={{ fontStyle: 'italic', fontSize: '14px' }}>
                      Your diary is waiting for its first memory. Turn to today's page and write your heart out!
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {allMemories.map((entry) => {
                      const entryDateObj = new Date(entry.entry_date + 'T00:00:00')
                      const formattedDate = entryDateObj.toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                      const preview = entry.content ? entry.content.replace(/\n+/g, ' ').slice(0, 90) : 'Photo memory recorded'
                      const isCurrent = entry.entry_date === (dateList[activeIndex]?.dateStr)

                      return (
                        <div
                          key={entry.entry_date}
                          onClick={() => {
                            handleMemorySelect(entry.entry_date)
                            setIsMemoriesOpen(false)
                          }}
                          style={{
                            padding: '14px 16px',
                            borderRadius: '8px',
                            background: isCurrent ? 'rgba(201, 162, 39, 0.15)' : 'rgba(255, 255, 255, 0.55)',
                            border: isCurrent ? '1px solid #C9A227' : '1px solid rgba(201, 162, 39, 0.2)',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                          }}
                          onMouseOver={(e) => {
                            if (!isCurrent) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.85)'
                          }}
                          onMouseOut={(e) => {
                            if (!isCurrent) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.55)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <span
                              style={{
                                fontFamily: "'Playfair Display', Georgia, serif",
                                fontSize: '15px',
                                fontWeight: 600,
                                color: '#5C4A2A',
                              }}
                            >
                              {formattedDate}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {entry.photo_url && <span title="Contains a photo memory">📷</span>}
                              {entry.mood && <span title={`Mood: ${entry.mood}`}>✦</span>}
                            </div>
                          </div>
                          <p
                            style={{
                              margin: 0,
                              fontFamily: "'Caveat', cursive, serif",
                              fontSize: '16px',
                              color: '#3B2A1E',
                              lineHeight: 1.35,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {preview}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
