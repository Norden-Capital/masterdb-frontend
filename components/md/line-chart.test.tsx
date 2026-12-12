import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { LineChart, niceMax, short, weekLabel } from "./line-chart"

describe("LineChart", () => {
  it("rounds the axis top and shortens axis numbers", () => {
    expect(niceMax(0)).toBe(2)
    expect(niceMax(1)).toBe(2)
    expect(niceMax(5)).toBe(6)
    expect(niceMax(7)).toBe(8)
    expect(niceMax(180)).toBe(200)
    expect(niceMax(412345)).toBe(500000)
    expect(short(950)).toBe("950")
    expect(short(1234)).toBe("1.2k")
    expect(short(412345)).toBe("412k")
    expect(short(2_500_000)).toBe("2.5M")
    expect(weekLabel("2026-10-05")).toMatch(/Oct\.? 5/)
  })

  it("reads each week with the keyboard and lists every point as a table", () => {
    const points = [{ x: "2026-10-05", y: 10 }, { x: "2026-10-12", y: 1500 }, { x: "2026-10-19", y: 2000 }]
    render(<LineChart title="Contacts in this business" unit="contacts" color="blue" points={points} />)
    const plot = screen.getByRole("group", { name: /Contacts in this business. Now 2,000 contacts/ })
    fireEvent.keyDown(plot, { key: "Home" })
    expect(screen.getByText(/Week of .*: 10 contacts/)).toBeTruthy()
    fireEvent.keyDown(plot, { key: "ArrowRight" })
    expect(screen.getByText(/Week of .*: 1,500 contacts/)).toBeTruthy()
    expect(screen.getAllByRole("row")).toHaveLength(4)
  })
})
