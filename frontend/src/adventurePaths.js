export const catalogPath = "/catalog/";

export const adventurePath = (id) => `${catalogPath}${id}/`;
export const partyPath = (id) => `${adventurePath(id)}party/`;
