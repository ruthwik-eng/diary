// src/components/VintageCalendar.jsx
// Handcrafted vintage parchment & brass calendar popover matching the diary aesthetic.

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { BROWN, MUTED, BRASS, BRASS_D } from '@/components/PinAtoms'

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function formatDate(year, month, day) {
  const m = String(month + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

export default function VintageCalendar({
  isOpen,
  onClose,
  selectedDate,
  onSelectDate,
  entryDates = [],
}) {
  const popoverRef = useRef(null)

  // Parse currently selected date or fallback to today
  const initialDate = selectedDate ? new Date(selectedDate + 'T00:00:00') : new Date()
  const [viewYear, setViewYear] = useState(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth())

  // Keep view in sync when selectedDate changes
  useEffect(() => {
    if (selectedDate) {
      const d = new Date(selectedDate + 'T00:00:00')
      if (!isNaN(d.getTime())) {
        setViewYear(d.getFullYear())
        setViewMonth(d.getMonth())
      }
    }
  }, [selectedDate])

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose()
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  // Today's actual date string
  const todayObj = new Date()
  const todayStr = formatDate(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate())

  // Set of dates with recorded entries
  const entriesSet = new Set(entryDates)

  // Navigation handlers
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear(y => y - 1)
    } else {
      setViewMonth(m => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear(y => y + 1)
    } else {
      setViewMonth(m => m + 1)
    }
  }

  const handlePrevYear = () => setViewYear(y => y - 1)
  const handleNextYear = () => setViewYear(y => y + 1)

  const handleJumpToToday = () => {
    setViewYear(todayObj.getFullYear())
    setViewMonth(todayObj.getMonth())
    onSelectDate(todayStr)
    onClose()
  }

  // Days calculation
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay()
  const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate()

  const calendarDays = []

  // Trailing previous month days
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear
    calendarDays.push({
      dayNum,
      dateStr: formatDate(prevYear, prevMonthIdx, dayNum),
      isCurrentMonth: false,
    })
  }

  // Current month days
  for (let dayNum = 1; dayNum <= daysInCurrentMonth; dayNum++) {
    calendarDays.push({
      dayNum,
      dateStr: formatDate(viewYear, viewMonth, dayNum),
      isCurrentMonth: true,
    })
  }

  // Leading next month days to complete 35 or 42 cells
  const remainingCells = (calendarDays.length <= 35 ? 35 : 42) - calendarDays.length
  for (let dayNum = 1; dayNum <= remainingCells; dayNum++) {
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear
    calendarDays.push({
      dayNum,
      dateStr: formatDate(nextYear, nextMonthIdx, dayNum),
      isCurrentMonth: false,
    })
  }

  return (
    <AnimatePresence>
      <motion.div
        ref={popoverRef}
        initial={{ opacity: 0, y: -6, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.96 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        style={{
          position: 'absolute',
          top: 'calc(100% + 8px)',
          left: 0,
          zIndex: 120,
          width: '310px',
          backgroundColor: '#F6EEE0',
          backgroundImage: `
            repeating-linear-gradient(
              transparent,
              transparent 23px,
              rgba(201, 162, 39, 0.07) 23px,
              rgba(201, 162, 39, 0.07) 24px
            )
          `,
          border: '1px solid rgba(201, 162, 39, 0.35)',
          borderRadius: '12px',
          padding: '18px 16px 14px',
          boxShadow: '0 12px 36px rgba(59, 42, 30, 0.22), 0 2px 8px rgba(0,0,0,0.06)',
          backdropFilter: 'blur(8px)',
          userSelect: 'none',
        }}
      >
        {/* Header: Month & Year with Navigation */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '14px',
          paddingBottom: '10px',
          borderBottom: '1px solid rgba(201, 162, 39, 0.25)',
        }}>
          {/* Previous Year / Month buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
            <button
              type="button"
              onClick={handlePrevYear}
              title="Previous Year"
              style={navBtnStyle}
              onMouseOver={hoverOn}
              onMouseOut={hoverOff}
            >
              «
            </button>
            <button
              type="button"
              onClick={handlePrevMonth}
              title="Previous Month"
              style={navBtnStyle}
              onMouseOver={hoverOn}
              onMouseOut={hoverOff}
            >
              ‹
            </button>
          </div>

          {/* Month & Year Title */}
          <div style={{ textAlign: 'center' }}>
            <span style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: '16px',
              fontWeight: 600,
              color: BROWN,
              letterSpacing: '0.02em',
            }}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
          </div>

          {/* Next Month / Year buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
            <button
              type="button"
              onClick={handleNextMonth}
              title="Next Month"
              style={navBtnStyle}
              onMouseOver={hoverOn}
              onMouseOut={hoverOff}
            >
              ›
            </button>
            <button
              type="button"
              onClick={handleNextYear}
              title="Next Year"
              style={navBtnStyle}
              onMouseOver={hoverOn}
              onMouseOut={hoverOff}
            >
              »
            </button>
          </div>
        </div>

        {/* Weekday column headers */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: '2px',
          marginBottom: '6px',
          textAlign: 'center',
        }}>
          {WEEKDAYS.map((wd) => (
            <span
              key={wd}
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: '12px',
                color: MUTED,
                fontStyle: 'italic',
                fontWeight: 600,
                padding: '4px 0',
              }}
            >
              {wd}
            </span>
          ))}
        </div>

        {/* Days Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: '3px',
        }}>
          {calendarDays.map(({ dayNum, dateStr, isCurrentMonth }) => {
            const isSelected = dateStr === selectedDate
            const isToday = dateStr === todayStr
            const hasEntry = entriesSet.has(dateStr)

            let cellBg = 'transparent'
            let textColor = isCurrentMonth ? BROWN : '#B3A188'
            let border = '1px solid transparent'
            let fontWeight = isCurrentMonth ? 500 : 400

            if (isSelected) {
              cellBg = BRASS
              textColor = '#241912'
              border = `1px solid ${BRASS_D}`
              fontWeight = 700
            } else if (isToday) {
              border = `1.5px solid ${BRASS}`
              fontWeight = 700
            }

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => {
                  onSelectDate(dateStr)
                  onClose()
                }}
                style={{
                  height: '34px',
                  borderRadius: '6px',
                  border,
                  backgroundColor: cellBg,
                  color: textColor,
                  fontFamily: "'EB Garamond', Georgia, serif",
                  fontSize: '15px',
                  fontWeight,
                  cursor: 'pointer',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  transition: 'background-color 0.15s, transform 0.15s, color 0.15s',
                  boxShadow: isSelected ? '0 2px 6px rgba(201, 162, 39, 0.35)' : 'none',
                }}
                onMouseOver={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.backgroundColor = 'rgba(201, 162, 39, 0.18)'
                    e.currentTarget.style.color = '#241912'
                  }
                }}
                onMouseOut={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.backgroundColor = cellBg
                    e.currentTarget.style.color = textColor
                  }
                }}
                title={hasEntry ? `${dateStr} (contains written entry)` : dateStr}
              >
                <span>{dayNum}</span>
                {/* Tiny ink pip for days that have written diary memories */}
                {hasEntry && (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: '2px',
                      width: '4px',
                      height: '4px',
                      borderRadius: '50%',
                      backgroundColor: isSelected ? '#3B2A1E' : BRASS,
                    }}
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* Footer: Quick Actions */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: '12px',
          paddingTop: '10px',
          borderTop: '1px solid rgba(201, 162, 39, 0.25)',
        }}>
          <button
            type="button"
            onClick={handleJumpToToday}
            style={{
              background: 'transparent',
              border: 'none',
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: '13px',
              fontStyle: 'italic',
              color: BROWN,
              cursor: 'pointer',
              padding: '4px 6px',
              textDecoration: 'underline',
              textUnderlineOffset: '2px',
              transition: 'color 0.15s',
            }}
            onMouseOver={(e) => { e.currentTarget.style.color = BRASS_D }}
            onMouseOut={(e) => { e.currentTarget.style.color = BROWN }}
          >
            Today's Entry
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: '12px',
              color: MUTED,
              cursor: 'pointer',
              padding: '4px 6px',
              letterSpacing: '0.05em',
            }}
            onMouseOver={(e) => { e.currentTarget.style.color = BROWN }}
            onMouseOut={(e) => { e.currentTarget.style.color = MUTED }}
          >
            Close
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}

const navBtnStyle = {
  background: 'transparent',
  border: '1px solid transparent',
  borderRadius: '4px',
  color: BROWN,
  fontSize: '16px',
  lineHeight: 1,
  padding: '4px 6px',
  cursor: 'pointer',
  fontFamily: 'serif',
  transition: 'background-color 0.15s, border-color 0.15s',
}

function hoverOn(e) {
  e.currentTarget.style.backgroundColor = 'rgba(201, 162, 39, 0.18)'
  e.currentTarget.style.borderColor = 'rgba(201, 162, 39, 0.3)'
}

function hoverOff(e) {
  e.currentTarget.style.backgroundColor = 'transparent'
  e.currentTarget.style.borderColor = 'transparent'
}
