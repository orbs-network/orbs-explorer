export const partnerLogOrigin = {
  filter: [{ exists: { field: "origin.keyword" } }],
  must_not: [
    {
      regexp: {
        "origin.keyword": {
          value:
            "(https?://)?(localhost|swap[.]orbs[.]network|spot-v2[.]vercel[.]app)(:[0-9]+)?(/.*)?",
          case_insensitive: true,
        },
      },
    },
    { term: { "origin.keyword": "" } },
  ],
};
