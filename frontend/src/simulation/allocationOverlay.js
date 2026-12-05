const palette = [0x6deeea, 0x89acff, 0xfab66e, 0xdba5ff, 0x85e69e]

export function allocationMarks(plan) {
  const groups = new Map(plan.vehicles.map(({ id }, index) => [id, palette[index % palette.length]]))
  return {
    victims: new Map([
      ...plan.assignments.map(({ victim_id, ambulance_id }) => [victim_id, groups.get(ambulance_id)]),
      ...plan.unassigned.map(({ victim_id }) => [victim_id, null]),
    ]),
    vehicles: new Map(plan.vehicles.filter(({ hospital_id }) => hospital_id).map(({ id }) => [id, groups.get(id)])),
    hospitals: new Map(plan.hospitals.filter(({ planned_arrivals }) => planned_arrivals)
      .map(({ id, ambulance_ids }) => [id, ambulance_ids.map((ambulance) => groups.get(ambulance))])),
  }
}
