import {
  DataSource,
  EntityManager,
  EntityTarget,
  ObjectLiteral,
  Repository,
} from 'typeorm';

/**
 * Base class for per-entity repositories. Every method can run inside or outside a transaction.
 */
export abstract class BaseRepository<T extends ObjectLiteral> {
  constructor(
    protected readonly ds: DataSource,
    private readonly entity: EntityTarget<T>,
  ) {}

  /**
   * Returns the TypeORM repository of this entity.
   * @param em Transaction entity manager; when omitted the default manager is used.
   * @returns Repository bound to `em` or to the default manager.
   */
  protected repo(em?: EntityManager): Repository<T> {
    return (em ?? this.ds.manager).getRepository(this.entity);
  }
}
