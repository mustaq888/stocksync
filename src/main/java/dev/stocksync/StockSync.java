package dev.stocksync;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.LockModeType;
import jakarta.persistence.Table;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@SpringBootApplication
public class StockSync {
    public static void main(String[] args) {
        SpringApplication.run(StockSync.class, args);
    }
}

@Entity
@Table(name = "stock_item")
class StockItem {
    @Id String sku;
    String label;
    int quantity;
    protected StockItem() {}
}

@Entity
@Table(name = "stock_movement")
class StockMovement {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    String sku;
    int delta;
    Instant recordedAt;
    protected StockMovement() {}
    StockMovement(String sku, int delta) {
        this.sku = sku;
        this.delta = delta;
        this.recordedAt = Instant.now();
    }
}

interface Items extends JpaRepository<StockItem, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select item from StockItem item where item.sku = ?1")
    Optional<StockItem> lockBySku(String sku);
}

interface Movements extends JpaRepository<StockMovement, Long> {}

@Service
class Warehouse {
    private final Items items;
    private final Movements movements;

    Warehouse(Items items, Movements movements) {
        this.items = items;
        this.movements = movements;
    }

    @Transactional
    public int adjust(String sku, int delta) {
        if (delta == 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Zero adjustment");
        StockItem item = items.lockBySku(sku)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown SKU"));
        long next = (long) item.quantity + delta;
        if (next < 0 || next > Integer.MAX_VALUE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Quantity outside supported range");
        }
        item.quantity = (int) next;
        movements.save(new StockMovement(sku, delta));
        return item.quantity;
    }
}

@RestController
@RequestMapping("/api")
class WarehouseApi {
    private final Items items;
    private final Movements movements;
    private final Warehouse warehouse;

    WarehouseApi(Items items, Movements movements, Warehouse warehouse) {
        this.items = items;
        this.movements = movements;
        this.warehouse = warehouse;
    }

    record Item(String sku, String label, int quantity) {}
    record Movement(Long id, String sku, int delta, Instant recordedAt) {}
    record Adjustment(@NotNull @Min(-100000) @Max(100000) Integer delta) {}
    record Balance(int quantity) {}

    @GetMapping("/items")
    List<Item> items() {
        return items.findAll(Sort.by("sku")).stream()
            .map(item -> new Item(item.sku, item.label, item.quantity)).toList();
    }

    @GetMapping("/movements")
    List<Movement> history() {
        return movements.findAll(PageRequest.of(0, 50, Sort.by(Sort.Direction.DESC, "id"))).stream()
            .map(row -> new Movement(row.id, row.sku, row.delta, row.recordedAt)).toList();
    }

    @PostMapping("/items/{sku}/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    Balance adjust(@PathVariable String sku, @Valid @RequestBody Adjustment adjustment) {
        return new Balance(warehouse.adjust(sku, adjustment.delta()));
    }
}
