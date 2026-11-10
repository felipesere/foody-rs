import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { meQueryOptions } from "./api/v1/session.ts";

export function Navbar() {
  const me = useQuery(meQueryOptions());

  return (
    <nav className="content-grid py-1lh border-solid border-ink border-b-2 dotted-bg">
      <ul className="flex flex-wrap gap-x-1ch gap-y-2lh">
        <li>
          <NavLink name={"Meal plan"} to={"/mealplan"} />
        </li>
        <li>
          <NavLink name={"Shopping"} to={"/"} />
        </li>
        <li>
          <NavLink name={"Ingredients"} to={"/ingredients"} />
        </li>
        <li>
          <NavLink name={"Recipes"} to={"/recipes"} />
        </li>
        <li>
          <NavLink name={me.data ? me.data.name : "Login"} to={"/login"} />
        </li>
      </ul>
    </nav>
  );
}

function NavLink(props: {
  name: string;
  // I would much rather use a type-safe variant here
  to: string;
}) {
  return (
    <Link
      activeProps={{
        className: "bg-surface-muted hover:bg-control",
      }}
      inactiveProps={{
        className: "bg-paper hover:bg-surface",
      }}
      className={
        "px-1ch py-0.5lh text-ink border-ink border-2 border-solid uppercase"
      }
      to={props.to}
    >
      {props.name}
    </Link>
  );
}
