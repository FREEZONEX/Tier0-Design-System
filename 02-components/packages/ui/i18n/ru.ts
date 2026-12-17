const ru = {
  ui: {
    common: {
      ok: 'ОК',
      cancel: 'Отмена',
      loading: 'Загрузка',
      close: 'Закрыть',
      more: 'Подробнее',
    },
    breadcrumb: {
      ariaLabel: 'Навигационная цепочка',
    },
    confirm: {
      deleteTitle: 'Удалить',
      deleteCta: 'Удалить',
      deletePromptRich: 'Удалить <name></name>? Это действие нельзя отменить.',
    },
    dialog: {
      ok: 'ОК',
      cancel: 'Отмена',
    },
    table: {
      selectionSummary:
        '{count, plural, one {Выбран # элемент} few {Выбрано # элемента} many {Выбрано # элементов} other {Выбрано # элемента}}',
      selectAll: 'Выбрать все: {total}',
      clear: 'Очистить',
      emptyAlt: 'Пустой',
      emptyTitle: 'Нет данных',
      emptyDesc: 'Сейчас нечего отображать.',
      resizeColumn: 'Изменить ширину столбца {columnName}',
    },
    pagination: {
      ariaLabel: 'Пагинация',
      previous: 'Предыдущий',
      next: 'Далее',
      goTo: 'Перейти к',
      page: 'Страница',
      totalItems:
        '{total, plural, one {Всего # элемент} few {Всего # элемента} many {Всего # элементов} other {Всего # элемента}}',
      perPage: '{size} / стр.',
      goToPreviousPage: 'Перейти на предыдущую страницу',
      goToNextPage: 'Перейти на следующую страницу',
      morePages: 'Больше страниц',
    },
    command: {
      paletteTitle: 'Панель команд',
      paletteDesc: 'Найдите команду для запуска...',
      searchPlaceholder: 'Искать...',
    },
    multiSelect: {
      placeholder: 'Выберите...',
      searchPlaceholder: 'Искать...',
      empty: 'Данные не найдены.',
    },
    filter: {
      title: 'Фильтр...',
      trigger: 'Фильтр',
      reset: 'Сброс',
      apply: 'Подать заявку сейчас',
    },
    sidebar: {
      title: 'Боковая панель',
      mobileDesc: 'Отображает боковую панель на мобильном телефоне.',
      toggle: 'Переключить боковую панель',
    },
    clipboard: {
      copy: 'Копировать',
      copied: 'Скопировано',
    },
    select: {
      placeholder: 'Выберите',
    },
  },
} as const;

export default ru;
