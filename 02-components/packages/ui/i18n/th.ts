const th = {
  ui: {
    common: {
      ok: 'ตกลง',
      cancel: 'ยกเลิก',
      loading: 'กำลังโหลด',
      close: 'ปิด',
      more: 'เพิ่มเติม',
    },
    breadcrumb: {
      ariaLabel: 'เส้นทางการนำทาง',
    },
    confirm: {
      deleteTitle: 'ลบ',
      deleteCta: 'ลบ',
      deletePromptRich: 'ลบ <name></name> หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้',
    },
    dialog: {
      ok: 'ตกลง',
      cancel: 'ยกเลิก',
    },
    table: {
      selectionSummary: 'เลือกแล้ว {count, plural, one {# รายการ} other {# รายการ}}',
      selectAll: 'เลือกทั้งหมด {total} รายการ',
      clear: 'ล้าง',
      emptyAlt: 'ว่าง',
      emptyTitle: 'ไม่มีข้อมูล',
      emptyDesc: 'ยังไม่มีข้อมูลที่จะแสดง',
      resizeColumn: 'ปรับขนาดคอลัมน์ {columnName}',
    },
    pagination: {
      ariaLabel: 'การแบ่งหน้า',
      previous: 'ก่อนหน้า',
      next: 'ถัดไป',
      goTo: 'ไปที่',
      page: 'หน้า',
      totalItems: '{total, plural, one {ทั้งหมด # รายการ} other {ทั้งหมด # รายการ}}',
      perPage: '{size} / หน้า',
      goToPreviousPage: 'ไปยังหน้าก่อนหน้า',
      goToNextPage: 'ไปยังหน้าถัดไป',
      morePages: 'หน้าเพิ่มเติม',
    },
    command: {
      paletteTitle: 'แผงคำสั่ง',
      paletteDesc: 'ค้นหาคำสั่งที่จะเรียกใช้...',
      searchPlaceholder: 'ค้นหา...',
    },
    multiSelect: {
      placeholder: 'เลือก...',
      searchPlaceholder: 'ค้นหา...',
      empty: 'ไม่พบข้อมูล',
    },
    filter: {
      title: 'กรอง...',
      trigger: 'กรอง',
      reset: 'รีเซ็ต',
      apply: 'ใช้ตัวกรอง',
    },
    sidebar: {
      title: 'แถบด้านข้าง',
      mobileDesc: 'แสดงแถบด้านข้างบนอุปกรณ์มือถือ',
      toggle: 'สลับแถบด้านข้าง',
    },
    clipboard: {
      copy: 'คัดลอก',
      copied: 'คัดลอกแล้ว',
    },
    select: {
      placeholder: 'โปรดเลือก',
    },
  },
} as const;

export default th;
