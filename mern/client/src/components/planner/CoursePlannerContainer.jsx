import { useState, useEffect } from "react";
import CoursePlanner from "./CoursePlanner";
import { processAuditForPlanner } from "../../utils/auditCoursePlanner";

const STORAGE_KEY = "userSchedulesV1";

const createDefaultSchedule = () =>
  Array(4)
    .fill()
    .map(() => ({
      fall: Array(3).fill(null),
      winter: Array(3).fill(null),
      spring: Array(3).fill(null),
    }));

const createScheduleRecord = (name = "Schedule 1") => ({
  id: `schedule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  name,
  schedule: createDefaultSchedule(),
  updatedAt: new Date().toISOString(),
});

const loadSchedulesFromStorage = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return { schedules: [createScheduleRecord()], activeScheduleId: null };
    }

    const parsed = JSON.parse(saved);
    const schedules = Array.isArray(parsed?.schedules) ? parsed.schedules : [];

    if (schedules.length === 0) {
      return { schedules: [createScheduleRecord()], activeScheduleId: null };
    }

    return {
      schedules,
      activeScheduleId: parsed?.activeScheduleId ?? schedules[0].id,
    };
  } catch (error) {
    console.error("Error loading schedules from localStorage:", error);
    return { schedules: [createScheduleRecord()], activeScheduleId: null };
  }
};

const isScheduleEmpty = (schedule) =>
  schedule.every((year) =>
    ["fall", "winter", "spring"].every((term) =>
      year[term].every((course) => course === null)
    )
  );

const CoursePlannerContainer = ({ parsedCourseData = { sections: [], metadata: {} } }) => {
  const [schedules, setSchedules] = useState([]);
  const [activeScheduleId, setActiveScheduleId] = useState(null);
  const [newScheduleName, setNewScheduleName] = useState("");

  const [yearLabels] = useState([
    "2024-2025",
    "2025-2026",
    "2026-2027",
    "2027-2028",
  ]);

  const [collapsedYears, setCollapsedYears] = useState(Array(4).fill(false));
  const [previewState, setPreviewState] = useState(null);
  const [dragTarget, setDragTarget] = useState({
    yearIndex: null,
    term: null,
    courseIndex: null,
  });
  const [invalidDrop, setInvalidDrop] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const { schedules: initialSchedules, activeScheduleId: storedActiveId } = loadSchedulesFromStorage();
    setSchedules(initialSchedules);
    setActiveScheduleId(storedActiveId ?? initialSchedules[0].id);
  }, []);

  const activeSchedule =
    schedules.find((savedSchedule) => savedSchedule.id === activeScheduleId) ?? schedules[0] ?? null;

  const schedule = activeSchedule?.schedule ?? createDefaultSchedule();

  const saveSchedules = (nextSchedules, nextActiveScheduleId = activeScheduleId) => {
    setSchedules(nextSchedules);
    setActiveScheduleId(nextActiveScheduleId);

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ schedules: nextSchedules, activeScheduleId: nextActiveScheduleId })
      );
    } catch (error) {
      console.error("Error saving schedules to localStorage:", error);
      alert("Could not save schedules to browser storage.");
    }
  };

  const updateActiveSchedule = (updatedSchedule) => {
    if (!activeSchedule) return;

    const nextSchedules = schedules.map((savedSchedule) =>
      savedSchedule.id === activeSchedule.id
        ? {
            ...savedSchedule,
            schedule: updatedSchedule,
            updatedAt: new Date().toISOString(),
          }
        : savedSchedule
    );

    saveSchedules(nextSchedules, activeSchedule.id);
  };

  // Effect to populate courses from audit data
  useEffect(() => {
    if (!activeSchedule || !parsedCourseData.sections || parsedCourseData.sections.length === 0) {
      return; // No audit data to process
    }

    if (!isScheduleEmpty(activeSchedule.schedule)) {
      return;
    }

    const emptySchedule = createDefaultSchedule();

    // Process audit sections and populate schedule
    const updatedSchedule = processAuditForPlanner(parsedCourseData.sections, emptySchedule);
    updateActiveSchedule(updatedSchedule);
  }, [parsedCourseData, activeScheduleId, activeSchedule?.id]);

  const toggleYearCollapse = (yearIndex) => {
    const newState = [...collapsedYears];
    newState[yearIndex] = !newState[yearIndex];
    setCollapsedYears(newState);
  };

  const calculateTermUnits = (courses) => {
    return courses.reduce((total, course) => total + (course ? course.credits : 0), 0);
  };

  const calculateAnnualUnits = (yearIndex) => {
    const year = schedule[yearIndex];
    return (
      calculateTermUnits(year.fall) +
      calculateTermUnits(year.winter) +
      calculateTermUnits(year.spring)
    );
  };

  const handleDragStart = (e, course, isFromSidebar = false, yearIndex = null, term = null, courseIndex = null) => {
    e.dataTransfer.setData("course", JSON.stringify(course));
    e.dataTransfer.setData("isFromSidebar", isFromSidebar.toString());
  
    if (!isFromSidebar) {
      e.dataTransfer.setData("sourceYearIndex", yearIndex.toString());
      e.dataTransfer.setData("sourceTerm", term);
      e.dataTransfer.setData("sourceCourseIndex", courseIndex.toString());
    }
  };
  

  const handleDragOver = (e, yearIndex, term, courseIndex) => {
    e.preventDefault();
    setDragTarget({ yearIndex, term, courseIndex });
  };

  const handleDrop = (e, yearIndex, term, courseIndex) => {
    e.preventDefault();
  
    const courseData = e.dataTransfer.getData("course");
    const isFromSidebar = e.dataTransfer.getData("isFromSidebar") === "true";
  
    if (!courseData) return;
  
    const course = JSON.parse(courseData);
    const newSchedule = [...schedule];
    const targetYear = newSchedule[yearIndex];
    if (!targetYear || !targetYear[term]) return; // ✅ defensive check
  
    const targetSlot = targetYear[term];
    const existingCourse = targetSlot[courseIndex];
  
    if (!isFromSidebar) {
      
      const sourceYearIndex = parseInt(e.dataTransfer.getData("sourceYearIndex"));
      const sourceTerm = e.dataTransfer.getData("sourceTerm");
      const sourceCourseIndex = parseInt(e.dataTransfer.getData("sourceCourseIndex"));
      
      if (
        sourceYearIndex === yearIndex &&
        sourceTerm === term &&
        sourceCourseIndex === courseIndex
      ) return;
  
      // const sourceCourse = newSchedule[sourceYearIndex]?.[sourceTerm]?.[sourceCourseIndex];
  
      // Swap or clear source
      if (existingCourse) {
        newSchedule[sourceYearIndex][sourceTerm][sourceCourseIndex] = existingCourse;
      } else {
        newSchedule[sourceYearIndex][sourceTerm][sourceCourseIndex] = null;
      }
    }
    
    {/* Ensure one empty slot remains */}
    targetSlot[courseIndex] = course;
  
    if (!targetSlot.some((c) => c === null)) {
      targetSlot.push(null);
    }
  
    updateActiveSchedule(newSchedule);
    setPreviewState(null);
  };
  
  const handleDragEnd = () => {
    setPreviewState(null);
    setInvalidDrop(false);
    setDragTarget({ yearIndex: null, term: null, courseIndex: null });
  };

  const handleRemoveCourse = (yearIndex, term, courseIndex) => {
    const newSchedule = [...schedule];
    const termCourses = newSchedule[yearIndex][term];
  
    // Remove the course
    termCourses[courseIndex] = null;
  
    // Count nulls
    const nullCount = termCourses.filter((c) => c === null).length;
  
    // Trim excess nulls if more than 1 null and total > 3 slots
    if (termCourses.length > 3 && nullCount > 1) {
      const trimmed = termCourses.filter((c) => c !== null); // keep non-null courses
  
      // Ensure 3 slots minimum + 1 empty
      while (trimmed.length < 2) trimmed.push(null);
      trimmed.push(null); // one empty slot
  
      newSchedule[yearIndex][term] = trimmed;
    }
  
    updateActiveSchedule(newSchedule);
  };

  const handleCreateSchedule = () => {
    const trimmedName = newScheduleName.trim();
    const scheduleName = trimmedName || `Schedule ${schedules.length + 1}`;
    const newSchedule = createScheduleRecord(scheduleName);
    const nextSchedules = [...schedules, newSchedule];
    saveSchedules(nextSchedules, newSchedule.id);
    setNewScheduleName("");
  };

  const handleSaveCurrentSchedule = () => {
    if (!activeSchedule) return;

    const nextSchedules = schedules.map((savedSchedule) =>
      savedSchedule.id === activeSchedule.id
        ? { ...savedSchedule, schedule, updatedAt: new Date().toISOString() }
        : savedSchedule
    );

    saveSchedules(nextSchedules, activeSchedule.id);
    alert(`Saved "${activeSchedule.name}"`);
  };

  const handleDeleteSchedule = () => {
    if (!activeSchedule) return;

    if (!window.confirm(`Delete schedule "${activeSchedule.name}"?`)) {
      return;
    }

    const nextSchedules = schedules.filter((savedSchedule) => savedSchedule.id !== activeSchedule.id);

    if (nextSchedules.length === 0) {
      const fallbackSchedule = createScheduleRecord();
      saveSchedules([fallbackSchedule], fallbackSchedule.id);
      return;
    }

    saveSchedules(nextSchedules, nextSchedules[0].id);
  };
  
  const getSlotClassName = (yearIndex, term, courseIndex) => {
    let className = "border rounded mb-2 p-2 ";

    // Check if this is the current drag target
    if (
      dragTarget.yearIndex === yearIndex &&
      dragTarget.term === term &&
      dragTarget.courseIndex === courseIndex
    ) {
      // If invalid drop, show red highlight
      if (invalidDrop) {
        className += "border-red-500 border-2 bg-red-50 ";
      } else {
        className += "border-blue-500 border-2 bg-blue-50 ";
      }
    }

    // Check if this is the destination in a preview
    if (
      previewState &&
      previewState.targetYearIndex === yearIndex &&
      previewState.targetTerm === term &&
      previewState.targetCourseIndex === courseIndex
    ) {
      className += "border-yellow-400 border-2 bg-yellow-50 ";
    }

    return className;
    
  };

  const handleExportToSheets = async () => {
    try {
      setLoading(true);
      
      const response = await fetch('http://localhost:5050/api/export/google-sheets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          schedule,
          yearLabels,
        }),
      });

      const data = await response.json();

      if (data.success) {
        // Open the Google Sheets URL in a new tab
        window.open(data.url, '_blank');
        alert('Schedule exported successfully! Opening Google Sheets...');
      } else {
        console.error('Export failed:', data.error);
        alert(`Export failed: ${data.error}`);
      }
    } catch (error) {
      console.error('Export error:', error);
      alert('Failed to export schedule. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="mb-4 p-4 border rounded-lg bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Schedule Manager</h3>

        <div className="flex flex-wrap gap-2 items-center mb-3">
          <select
            value={activeScheduleId ?? ""}
            onChange={(e) => setActiveScheduleId(e.target.value)}
            className="border rounded px-3 py-2 bg-white"
          >
            {schedules.map((savedSchedule) => (
              <option key={savedSchedule.id} value={savedSchedule.id}>
                {savedSchedule.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleSaveCurrentSchedule}
            className="bg-blue-500 text-white px-3 py-2 rounded hover:bg-blue-600"
          >
            Save Current
          </button>

          <button
            onClick={handleDeleteSchedule}
            className="bg-red-500 text-white px-3 py-2 rounded hover:bg-red-600"
          >
            Delete Current
          </button>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={newScheduleName}
            onChange={(e) => setNewScheduleName(e.target.value)}
            placeholder="New schedule name"
            className="border rounded px-3 py-2 min-w-[220px]"
          />
          <button
            onClick={handleCreateSchedule}
            className="bg-green-500 text-white px-3 py-2 rounded hover:bg-green-600"
          >
            Create Schedule
          </button>
        </div>
      </div>

      <CoursePlanner
        schedule={schedule}
        yearLabels={yearLabels}
        collapsedYears={collapsedYears}
        toggleYearCollapse={toggleYearCollapse}
        calculateAnnualUnits={calculateAnnualUnits}
        calculateTermUnits={calculateTermUnits}
        handleDragStart={handleDragStart}
        handleDragEnd={handleDragEnd}
        handleDragOver={handleDragOver}
        handleDrop={handleDrop}
        handleRemoveCourse={handleRemoveCourse}
        previewState={previewState}
        dragTarget={dragTarget}
        invalidDrop={invalidDrop}
        getSlotClassName={getSlotClassName}
        onExportToSheets={handleExportToSheets}
        loading={loading}
      />
    </div>
  );
};

export default CoursePlannerContainer;
