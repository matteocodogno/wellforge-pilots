"""GET /items/low-stock against a real database (AC-3.x)."""

import pytest
from django.test import Client

from stock.models import Item

pytestmark = [pytest.mark.integration, pytest.mark.django_db]


def make(*quantities: int) -> list[Item]:
    return [
        Item.objects.create(name=f"n{i}", sku=f"S{i}", quantity=q) for i, q in enumerate(quantities)
    ]


def quantities(response) -> list[int]:
    return [item["quantity"] for item in response.json()]


def test_default_threshold_is_5_and_strictly_less():  # AC-3.1
    make(2, 5, 9)
    response = Client().get("/items/low-stock")
    assert response.status_code == 200
    assert quantities(response) == [2]


def test_threshold_param_widens_the_result():  # AC-3.2
    make(2, 5, 9)
    assert quantities(Client().get("/items/low-stock?threshold=10")) == [2, 5, 9]


def test_quantity_equal_to_threshold_is_excluded():  # AC-3.3
    make(5)
    assert Client().get("/items/low-stock?threshold=5").json() == []


def test_zero_quantity_is_below_threshold_1():  # AC-3.4
    make(0)
    assert quantities(Client().get("/items/low-stock?threshold=1")) == [0]


def test_nothing_below_threshold_is_an_empty_list():  # AC-3.5
    make(9)
    response = Client().get("/items/low-stock")
    assert response.status_code == 200
    assert response.json() == []


def test_threshold_0_is_an_empty_list():  # AC-3.6
    make(0, 1)
    response = Client().get("/items/low-stock?threshold=0")
    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.parametrize("query", ["threshold=-1", "threshold=abc", "threshold="])
def test_an_invalid_threshold_is_a_400(query):  # AC-3.7
    response = Client().get(f"/items/low-stock?{query}")
    assert response.status_code == 400
    assert response.json()["error"] == "validation_failed"


def test_results_are_shaped_and_ordered_by_quantity_then_id():  # AC-3.8
    a, b, c = make(3, 1, 3)
    response = Client().get("/items/low-stock")
    assert response.json() == [
        {"id": b.id, "name": b.name, "sku": b.sku, "quantity": 1},
        {"id": a.id, "name": a.name, "sku": a.sku, "quantity": 3},
        {"id": c.id, "name": c.name, "sku": c.sku, "quantity": 3},
    ]


def test_low_stock_is_the_listing_not_an_item_id():  # AC-3.9
    response = Client().get("/items/low-stock")
    assert response.status_code == 200
    assert isinstance(response.json(), list)
