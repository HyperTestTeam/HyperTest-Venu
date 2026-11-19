
import { useState } from "react";
import "./EarningsCalculator.css";

const categories = [
  {
    id: "electronics",
    name: "Electronics",
    icon: "💻",
    rate: 160,
  },
  {
    id: "fashion",
    name: "Fashion & Accessories",
    icon: "👕",
    rate: 160,
  },
  {
    id: "beauty",
    name: "Beauty & Skin",
    icon: "💄",
    rate: 160,
  },
  {
    id: "groceries",
    name: "Groceries",
    icon: "🛒",
    rate: 160,
  },
];

export default function EarningsCalculator() {
  const [orders, setOrders] = useState({
    electronics: 35,
    fashion: 65,
    beauty: 30,
    groceries: 25,
  });

  const totalOrders = Object.values(orders).reduce(
    (sum, value) => sum + value,
    0
  );

  const totalEarnings = categories.reduce(
    (total, category) =>
      total + orders[category.id] * category.rate,
    0
  );

  const handleChange = (id, value) => {
    setOrders((previous) => ({
      ...previous,
      [id]: Number(value),
    }));
  };

  return (
    <section className="earningsSection">
      <div className="earningsContainer">

        <h2 className="earningsHeading">
          <span className="headingDecoration">❮</span>
          How much can you earn in a month?
          <span className="headingDecoration">❯</span>
        </h2>

        <div className="earningsCard">

          <p className="calculatorLabel">
            Choose no. of orders
          </p>

          <div className="dottedDivider"></div>

          <div className="categoriesList">

            {categories.map((category) => {
              const value = orders[category.id];

              return (
                <div className="categoryRow" key={category.id}>

                  <div className="categoryIcon">
                    {category.icon}
                  </div>

                  <div className="categoryContent">

                    <div className="categoryInfo">
                      <span>{category.name}</span>
                      <span className="orderCount">
                        {value}
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={value}
                      aria-label={`${category.name} orders`}
                      onChange={(event) =>
                        handleChange(
                          category.id,
                          event.target.value
                        )
                      }
                      className="earningsSlider"
                      style={{
                        background: `linear-gradient(to right, #005b49 ${value}%, #a0bdb7 ${value}%)`,
                      }}
                    />

                  </div>
                </div>
              );
            })}

          </div>

          <div className="earningsSummary">
            <div className="summaryItem">
              <span>Total Orders:</span>
              <strong>{totalOrders}</strong>
            </div>

            <div className="summaryItem">
              <span>Your earnings:</span>
              <strong className="earningsAmount">
                ₹ {totalEarnings.toLocaleString("en-IN")}
              </strong>
            </div>
          </div>

          <p className="earningsNote">
            *Illustrative earnings based on sample rates.
            Actual earnings may vary.
          </p>

        </div>
      </div>
    </section>
  );
}
