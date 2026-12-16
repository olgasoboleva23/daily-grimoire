// The notes made by the Daily Grimoire commands ("Daily Grimoire: New …"): their choices (a
// watch / read / game item's types and statuses, for its window) and their contents.
// note(values, today) gives Doc its properties, body and sections; the file holds the title.

import { t } from "#/shared/i18n/index.js";

const pairs = list => list.map(([label, value]) => ({ label, value }));

const item = ({ type, ...rest }) => ({
  ...rest,
  note: (v, today) => ({
    props: {
      type,
      ...(rest.types
        ? { media_type: v.media_type, status: v.status }
        : { status: v.status, genre: v.genre }),
      rating: v.rating, ...(type === "game" ? { hours: null } : {}), created: today, tags: null,
    },
    sections: { Notes: "" },
  }),
});

export const KINDS = {
  watch: item({
    type: "watch", id: "new-watch-item", name: t("widgets.collection.newWatch"),
    folder: "03 Resources/Collections/Watchlist",
    types: pairs([
      [t("widgets.collection.movie"), "movie"],
      [t("widgets.collection.movieSeries"), "movie_series"],
      [t("widgets.collection.cartoon"), "cartoon"],
      [t("widgets.collection.animatedSeries"), "animated_series"],
      [t("widgets.collection.tv"), "tv"],
      [t("widgets.collection.anime"), "anime"],
      [t("widgets.collection.documentary"), "doc"],
      [t("common.fields.other"), "other"],
    ]),
    statuses: pairs([
      [t("widgets.collection.toWatch"), "to_watch"],
      [t("widgets.collection.watching"), "watching"],
      [t("widgets.collection.completed"), "completed"],
      [t("widgets.collection.dropped"), "dropped"],
    ]),
  }),
  read: item({
    type: "read", id: "new-read-item", name: t("widgets.collection.newRead"),
    folder: "03 Resources/Collections/Readlist",
    types: pairs([
      [t("widgets.collection.fanfiction"), "fanfiction"],
      [t("widgets.collection.fiction"), "fiction"],
      [t("widgets.collection.manga"), "manga"],
      [t("widgets.collection.science"), "scientific_pop"],
      [t("widgets.collection.it"), "it"],
    ]),
    statuses: pairs([
      [t("widgets.collection.toRead"), "to_read"],
      [t("widgets.collection.reading"), "reading"],
      [t("widgets.collection.completed"), "completed"],
      [t("widgets.collection.dropped"), "dropped"],
    ]),
  }),
  game: item({
    type: "game", id: "new-game-item", name: t("widgets.collection.newGame"),
    folder: "03 Resources/Collections/Gamelist",
    statuses: pairs([
      [t("widgets.collection.toPlay"), "to_play"],
      [t("widgets.collection.playing"), "playing"],
      [t("widgets.collection.completed"), "completed"],
      [t("widgets.collection.paused"), "paused"],
      [t("widgets.collection.dropped"), "dropped"],
    ]),
  }),
  recipe: {
    id: "new-recipe", name: t("widgets.collection.newRecipe"),
    folder: "03 Resources/Collections/Recipes",
    note: () => ({
      props: { type: "recipe", tags: [], source: null, time: null, difficulty: null, rating: null },
      sections: { Steps: "", Notes: "", Variations: "" },
    }),
  },
  work: {
    id: "new-work-task", name: t("widgets.collection.newWorkTask"),
    folder: "01 Projects/Work/tasks",
    setting: "workTasks",
    file: (v, names) => {
      const last = Math.max(0, ...names.map(n => Number(n.match(/^(\d+)_/)?.[1] || 0)));

      return `${last + 1}_${v.title.trim().toLowerCase().replace(/\s+/g, "_")}`;
    },
    note: (v, today) => ({
      props: { status: "active", created: today, asana: null },
      sections: {
        "Зачем": "<!-- 1–3 строки: ссылка на Asana, что нужно или что сломано -->",
        "Сделать": "- [ ] ",
        "Лог": "<!-- всё свободное: созвоны, находки, решения, команды. Новое сверху, с датой. "
          + "Код — в блоках ``` -->",
        "Проверка": "<!-- как убедиться, что работает: шаги, ссылки, тест-чек-лист -->",
      },
    }),
  },
};

export const daily = {
  link: (folder, { date }) => folder ? `${folder}/${date}` : date,
  note: ({ date, title }) => ({
    props: { date }, title, sections: { "📝 Notes": "", "🎯 XP Log": "-" },
  }),
};
