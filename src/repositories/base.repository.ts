import {
  DataSource,
  EntityManager,
  EntityTarget,
  ObjectLiteral,
  Repository,
} from 'typeorm';

export abstract class BaseRepository<T extends ObjectLiteral> {
  constructor(
    protected readonly ds: DataSource,
    private readonly entity: EntityTarget<T>,
  ) {}

  /** The entity repository on `em` (a transaction) or the default manager. */
  protected repo(em?: EntityManager): Repository<T> {
    return (em ?? this.ds.manager).getRepository(this.entity);
  }
}
